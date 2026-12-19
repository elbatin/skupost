import type { Polar } from "@polar-sh/sdk";
import type { PaymentMethod } from "@polar-sh/sdk/models/components/paymentmethod.js";
import type { Subscription } from "@polar-sh/sdk/models/components/subscription.js";
import { polarClient } from "@/lib/polar/client";
import { polarMode, type PolarMode } from "@/lib/polar/env";
import { captureRouteError } from "@/lib/sentry";

export type PolarCard = {
  brand: string;
  last4: string;
};

export type PolarSubscriptionSnapshot = {
  id: string;
  customerId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  productId: string | null;
};

function polarModes(): PolarMode[] {
  return polarMode() === "production"
    ? ["production", "sandbox"]
    : ["sandbox", "production"];
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function snapshotFromPolar(sub: Subscription): PolarSubscriptionSnapshot {
  return {
    id: sub.id,
    customerId: sub.customerId,
    status: sub.status,
    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
    currentPeriodStart: iso(sub.currentPeriodStart),
    currentPeriodEnd: iso(sub.currentPeriodEnd),
    productId: sub.productId ?? null,
  };
}

function isCard(
  method: PaymentMethod,
): method is Extract<PaymentMethod, { type: "card" }> {
  return method.type === "card";
}

function firstCard(methods: PaymentMethod[]): PolarCard | null {
  const cards = methods.filter(isCard);
  const preferred = cards.find((method) => method.isDefault) ?? cards[0];
  const brand = preferred?.methodMetadata?.brand?.trim();
  const last4 = preferred?.methodMetadata?.last4?.trim();
  if (!brand || !last4) return null;
  return { brand, last4 };
}

async function firstListItems<T>(listed: Promise<unknown>): Promise<T[]> {
  const page = await listed;
  if (!page || typeof page !== "object") return [];
  const record = page as { result?: { items?: T[] }; items?: T[] };
  if (Array.isArray(record.result?.items)) return record.result.items;
  if (Array.isArray(record.items)) return record.items;
  return [];
}

export function localStatusFromPolar(
  status: string,
  cancelAtPeriodEnd: boolean,
): "active" | "past_due" | "canceled" {
  if (status === "past_due") return "past_due";
  if (
    cancelAtPeriodEnd ||
    status === "canceled" ||
    status === "unpaid" ||
    status === "incomplete_expired"
  ) {
    return "canceled";
  }
  return "active";
}

async function createSession(
  polar: Polar,
  identity: { customerId: string } | { externalCustomerId: string },
  returnUrl?: string,
) {
  if ("customerId" in identity) {
    return polar.customerSessions.create({
      customerId: identity.customerId,
      ...(returnUrl ? { returnUrl } : {}),
    });
  }
  return polar.customerSessions.create({
    externalCustomerId: identity.externalCustomerId,
    ...(returnUrl ? { returnUrl } : {}),
  });
}

async function openSession(
  polar: Polar,
  input: { customerId?: string; externalCustomerId?: string; returnUrl: string },
): Promise<{ url: string; customerId: string } | null> {
  const identity = input.customerId
    ? { customerId: input.customerId }
    : { externalCustomerId: input.externalCustomerId! };

  let session;
  try {
    session = await createSession(polar, identity, input.returnUrl);
  } catch {
    session = await createSession(polar, identity);
  }
  const url = session.customerPortalUrl?.trim();
  if (!url) return null;
  return { url, customerId: session.customerId };
}

async function resolveCustomerId(
  polar: Polar,
  userId: string,
  email: string | undefined,
  customerId: string | undefined,
  subscriptionId: string | undefined,
): Promise<string | undefined> {
  if (customerId) {
    try {
      const customer = await polar.customers.get({ id: customerId });
      if (customer.id) return customer.id;
    } catch (error) {
      captureRouteError("polar_customer_get", { step: "customers.get" }, error);
    }
  }

  try {
    const customer = await polar.customers.getExternal({ externalId: userId });
    if (customer.id) return customer.id;
  } catch (error) {
    captureRouteError("polar_customer_get_external", { step: "customers.getExternal" }, error);
  }

  if (subscriptionId) {
    try {
      const sub = await polar.subscriptions.get({ id: subscriptionId });
      if (sub.customerId) return sub.customerId;
    } catch (error) {
      captureRouteError("polar_subscription_get", { step: "subscriptions.get" }, error);
    }
  }

  if (email) {
    try {
      const items = await firstListItems(
        polar.customers.list({ email, limit: 1 }),
      );
      const first = (items as Array<{ id?: string }>)[0];
      if (first?.id) return first.id;
    } catch (error) {
      captureRouteError("polar_customer_list", { step: "customers.list" }, error);
    }
  }

  return undefined;
}

export async function createCustomerPortalUrl(input: {
  userId: string;
  email?: string;
  customerId?: string | null;
  subscriptionId?: string | null;
  returnUrl: string;
}): Promise<string | null> {
  const customerId = input.customerId?.trim() || undefined;
  const subscriptionId = input.subscriptionId?.trim() || undefined;

  for (const mode of polarModes()) {
    const polar = polarClient(mode);
    if (!polar) continue;

    try {
      if (customerId) {
        const opened = await openSession(polar, { customerId, returnUrl: input.returnUrl });
        if (opened) return opened.url;
      }
    } catch (error) {
      captureRouteError("polar_portal_session", { mode, step: "customerId" }, error);
    }

    try {
      const opened = await openSession(polar, {
        externalCustomerId: input.userId,
        returnUrl: input.returnUrl,
      });
      if (opened) return opened.url;
    } catch (error) {
      captureRouteError("polar_portal_session", { mode, step: "externalCustomerId" }, error);
    }

    try {
      const resolved = await resolveCustomerId(
        polar,
        input.userId,
        input.email,
        customerId,
        subscriptionId,
      );
      if (resolved) {
        const opened = await openSession(polar, {
          customerId: resolved,
          returnUrl: input.returnUrl,
        });
        if (opened) return opened.url;
      }
    } catch (error) {
      captureRouteError("polar_portal_session", { mode, step: "resolvedCustomer" }, error);
    }
  }

  return null;
}

export async function loadPolarSubscription(input: {
  userId: string;
  customerId?: string | null;
  subscriptionId?: string | null;
}): Promise<PolarSubscriptionSnapshot | null> {
  const customerId = input.customerId?.trim() || undefined;
  const subscriptionId = input.subscriptionId?.trim() || undefined;

  for (const mode of polarModes()) {
    const polar = polarClient(mode);
    if (!polar) continue;

    if (subscriptionId) {
      try {
        const sub = await polar.subscriptions.get({ id: subscriptionId });
        return snapshotFromPolar(sub);
      } catch (error) {
        captureRouteError("polar_subscription_load", { mode, step: "get" }, error);
      }
    }

    try {
      const items = await firstListItems(
        polar.subscriptions.list({
          externalCustomerId: input.userId,
          limit: 10,
        }),
      );
      const typed = items as Subscription[];
      const match =
        typed.find((item) => item.status === "active" || item.status === "past_due") ??
        typed.find((item) => item.cancelAtPeriodEnd) ??
        typed[0];
      if (match) return snapshotFromPolar(match);
    } catch (error) {
      captureRouteError("polar_subscription_load", { mode, step: "listExternal" }, error);
    }

    if (customerId) {
      try {
        const items = await firstListItems(
          polar.subscriptions.list({
            customerId,
            limit: 10,
          }),
        );
        const typed = items as Subscription[];
        const match =
          typed.find((item) => item.status === "active" || item.status === "past_due") ??
          typed.find((item) => item.cancelAtPeriodEnd) ??
          typed[0];
        if (match) return snapshotFromPolar(match);
      } catch (error) {
        captureRouteError("polar_subscription_load", { mode, step: "listCustomer" }, error);
      }
    }
  }

  return null;
}

export async function loadPolarCard(input: {
  userId: string;
  customerId?: string | null;
}): Promise<PolarCard | null> {
  const customerId = input.customerId?.trim() || undefined;

  for (const mode of polarModes()) {
    const polar = polarClient(mode);
    if (!polar) continue;

    if (customerId) {
      try {
        const items = await firstListItems(
          polar.customers.listPaymentMethods({ id: customerId, limit: 10 }),
        );
        const card = firstCard(items as PaymentMethod[]);
        if (card) return card;
      } catch (error) {
        captureRouteError("polar_payment_methods", { mode, step: "byId" }, error);
      }
    }

    try {
      const items = await firstListItems(
        polar.customers.listPaymentMethodsExternal({
          externalId: input.userId,
          limit: 10,
        }),
      );
      const card = firstCard(items as PaymentMethod[]);
      if (card) return card;
    } catch (error) {
      captureRouteError("polar_payment_methods", { mode, step: "byExternal" }, error);
    }
  }

  return null;
}

export async function cancelPolarSubscriptionAtPeriodEnd(
  subscriptionId: string,
): Promise<PolarSubscriptionSnapshot> {
  let lastError: unknown;
  for (const mode of polarModes()) {
    const polar = polarClient(mode);
    if (!polar) continue;
    try {
      const current = await polar.subscriptions.get({ id: subscriptionId });
      if (current.cancelAtPeriodEnd || current.status === "canceled") {
        return snapshotFromPolar(current);
      }
      const updated = await polar.subscriptions.update({
        id: subscriptionId,
        subscriptionUpdate: { cancelAtPeriodEnd: true },
      });
      return snapshotFromPolar(updated);
    } catch (error) {
      lastError = error;
      const name =
        error && typeof error === "object" && "name" in error
          ? String((error as { name?: string }).name)
          : "";
      if (name === "AlreadyCanceledSubscription") {
        try {
          const current = await polar.subscriptions.get({ id: subscriptionId });
          return snapshotFromPolar(current);
        } catch (inner) {
          captureRouteError("polar_subscription_cancel", { mode, step: "already" }, inner);
        }
      }
      captureRouteError("polar_subscription_cancel", { mode }, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("polar_cancel_failed");
}
