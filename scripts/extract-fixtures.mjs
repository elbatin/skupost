import assert from "node:assert/strict";
import {
  parseAmazon,
  parseEbayFromHtml,
  parseEtsyFromHtml,
  parseHepsiburadaFromHtml,
  parseItempropFromHtml,
  parseShopifyFromHtml,
  parseTargetFromHtml,
  parseTrendyolFromHtml,
  parseWalmartFromHtml,
  parseWayfairFromHtml,
  parseNeweggFromHtml,
  parseBestBuyFromHtml,
  parseUniqloFromHtml,
  parseBagguFromHtml,
  parseCeraveFromHtml,
  parseIkeaFromHtml,
  parseNikeFromHtml,
  parseAppleFromHtml,
  dropUnavailableAmazonFallbackPrice,
} from "../lib/extract/sites.ts";
import { isLostProductPage } from "../lib/extract/lost-page.ts";
import { isHtmlBotWall } from "../lib/extract/bot-wall.ts";
import { isHandEntryHost, isOpenHandEntryReason, extractFailureCode } from "../lib/extract/hand-entry.ts";
import { currencyFromHost, formatShopPrice, pickUniqloAmount } from "../lib/extract/currency.ts";
import { parseJsonLdFromHtml } from "../lib/extract/json-ld.ts";
import { parseOpenGraphFromHtml } from "../lib/extract/open-graph.ts";
import { amazonProductUrl } from "../lib/extract/amazon-url.ts";
import { amazonContinueUrl, isAmazonContinueWall } from "../lib/extract/amazon-wall.ts";
import { shopifyHandleFromHtml, shopifyProductHandle } from "../lib/extract/shopify-handle.ts";
import { listingParrot, salvageListingParrot } from "../lib/ai/listing-parrot.ts";
import { loginHref, safeNextPath } from "../lib/auth/safe-next.ts";

function cleanProductTitle(raw) {
  let title = raw.replace(/\s+/g, " ").trim();
  title = title.replace(
    /\s+[|\-–—:]\s+(amazon|etsy|ebay|walmart|target|shopify|wayfair|ikea|hepsiburada|trendyol|uniqlo)[^]*$/i,
    "",
  );
  const colon = title.lastIndexOf(" : ");
  if (colon > 12 && /amazon/i.test(title.slice(colon))) title = title.slice(0, colon).trim();
  title = title.replace(/(\d)\s+"$/g, "$1\"");
  return title.trim() || raw.trim();
}

function isJunkProductTitle(title) {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length < 4) return true;
  if (/^(undefined|null|nan)$/i.test(t)) return true;
  if (/access to this page has been denied/i.test(t)) return true;
  if (/computer parts, laptops, electronics/i.test(t)) return true;
  if (/buy undefined|read reviews and buy/i.test(t)) return true;
  if (/^amazon(\.[a-z.]+)?\s*[:|]/i.test(t)) return true;
  if (/hang tight|routing to checkout/i.test(t)) return true;
  if (/women.?s sweaters, cardigans and rollneck/i.test(t)) return true;
  if (/stylish water bottles, travel mugs/i.test(t)) return true;
  if (/^products$/i.test(t)) return true;
  if (/ve fiyatlar/i.test(t)) return true;
  if (/elbiseler 20\d{2}/i.test(t)) return true;
  if (/addtocol?cart sticky|3grid addtocart/i.test(t)) return true;
  if (/allbirds:?\s*sustainable/i.test(t)) return true;
  if (/shop sustainable footwear/i.test(t)) return true;
  if (/^men'?s shoes$/i.test(t)) return true;
  return false;
}

const amazonHtml = `
<span id="productTitle">  Orret Home 20 Adet Askı : Amazon.com.tr: Ev ve Yaşam </span>
<div id="feature-bullets">
<span class="a-list-item"> İnce Tasarım: Slim plastik yapı. </span>
<span class="a-list-item"> Dayanıklı Malzeme: Yüksek kaliteli plastik. </span>
</div>
<a id="bylineInfo" href="/stores/OrretHome/page/ABC">Orret Home Store</a>
<span class="a-offscreen">189,00TL</span>
<script>"priceAmount":189.00 "hiRes": "https://m.media-amazon.com/images/I/71mWZ3lx4yL._AC_SL1500_.jpg"</script>
`;
const amazon = parseAmazon(null, amazonHtml, new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"));
amazon.title = amazon.title ? cleanProductTitle(amazon.title) : amazon.title;
assert.equal(amazon.title?.includes("Orret Home"), true);
assert.equal(amazon.title?.includes("Amazon.com.tr"), false);
assert.equal(amazon.price, "189");
assert.equal(amazon.currency, "TRY");
assert.equal(amazon.brand, "Orret Home");
assert.match(amazon.description ?? "", /İnce Tasarım/);

const amazonJsonOnly = parseAmazon(
  null,
  `"itemName":"Orret Home Plastic Hangers" "priceAmount":42.5 "productDescription":"Slim plastic hangers for shirts and coats in a 20-pack for the closet."`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonJsonOnly.title, "Orret Home Plastic Hangers");
assert.equal(amazonJsonOnly.price, "42.5");
assert.equal(amazonJsonOnly.currency, "USD");
assert.match(amazonJsonOnly.description ?? "", /Slim plastic hangers/);

const amazonSpanJunk = parseAmazon(
  null,
  `"itemName":"Echo Dot" "priceAmount":79.99 "featureBullets":"Play music from Spotify. <span Alexa is happy to help. Keep your home comfortable with compatible devices."`,
  new URL("https://www.amazon.com/dp/B09B8V1LZ3"),
);
assert.equal(/<span/i.test(amazonSpanJunk.description ?? ""), false);
assert.match(amazonSpanJunk.description ?? "", /Alexa is happy to help/);

const amazonLongTitle = parseAmazon(
  null,
  `<span id="productTitle">Amazon Echo Dot (newest model) - Vibrant sounding speaker, Designed for Alexa+, Great for bedrooms, dining rooms and offices, Charcoal</span>
<a id="bylineInfo">Visit the Amazon Echo & Alexa Store</a>
<span class="a-offscreen">$79.99</span>`,
  new URL("https://www.amazon.com/dp/B09B8V1LZ3"),
);
assert.equal(amazonLongTitle.title, "Amazon Echo Dot (newest model)");
assert.equal(amazonLongTitle.price, "79.99");
assert.equal(amazonLongTitle.brand, undefined);

const amazonOverview = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>
<div id="productOverview_feature_div">
<td class="a-span3"><span>Renk</span></td><td class="a-span9"><span>Siyah</span></td>
</div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonOverview.description ?? "", /Renk: Siyah/);

const amazonLong = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><div id="productDescription"><p>Gardrop için slim plastik.</p></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonLong.description ?? "", /Gardrop için slim/);

const amazonAplus = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><div id="aplus_feature_div"><p>Kaymaz omuz.</p></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonAplus.description ?? "", /Kaymaz omuz/);

const amazonFacts = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>
<div id="productFactsDesktop_feature_div">
<span class="a-color-base">Adet</span><span class="a-color-base">20</span>
</div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonFacts.description ?? "", /Adet: 20/);

const amazonTwister = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>
<div id="twister"><label class="a-form-label">Renk</label><span class="selection">Siyah</span></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonTwister.description ?? "", /Renk: Siyah/);

const amazonBtf = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>
<div id="feature-bullets-btf"><span class="a-list-item"> Çelik kanca. </span></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonBtf.description ?? "", /Çelik kanca/);

const amazonBuyBox = parseAmazon(
  null,
  `<span id="productTitle">iPad</span>
<div id="corePriceDisplay_desktop_feature_div">
<span class="a-price-whole">269</span><span class="a-price-fraction">00</span>
</div>
<script>"priceAmount":501.60 "displayPrice":"$501.60"</script>`,
  new URL("https://www.amazon.com/dp/B0D47NK52H"),
);
assert.equal(amazonBuyBox.price, "269");
assert.equal(amazonBuyBox.currency, "USD");

const amazonPay = parseAmazon(
  null,
  `<span id="productTitle">iPad</span>
<span class="a-price priceToPay"><span class="a-offscreen">$269.00</span></span>
<script>"priceAmount":501.60 "displayPrice":"$501.60"</script>`,
  new URL("https://www.amazon.com/dp/B09G9FPHY6"),
);
assert.equal(amazonPay.price, "269");

const amazonVisibleOverJson = parseAmazon(
  null,
  `<span id="productTitle">iPad</span>
<div id="ppd"><span class="a-price-whole">269</span><span class="a-price-fraction">00</span></div>
<script>"displayPrice":"$501.60" "priceAmount":501.60</script>`,
  new URL("https://www.amazon.com/dp/B09G9FPHY6"),
);
assert.equal(amazonVisibleOverJson.price, "269");

const amazonSkipList = parseAmazon(
  null,
  `<span id="productTitle">iPad</span>
<div id="corePriceDisplay_desktop_feature_div">
<span class="a-price a-text-price"><span class="a-offscreen">$501.60</span><span class="a-price-whole">501</span><span class="a-price-fraction">60</span></span>
<span class="a-price"><span class="a-offscreen">$269.00</span><span class="a-price-whole">269</span><span class="a-price-fraction">00</span></span>
</div>`,
  new URL("https://www.amazon.com/dp/B09G9FPHY6"),
);
assert.equal(amazonSkipList.price, "269");

const amazonWarn = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><div id="important-information"><p>Çocuklardan uzak tutun.</p></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonWarn.description ?? "", /Çocuklardan uzak/);
assert.match(amazon.image_url ?? "", /media-amazon/);

const amazonImgFallback = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><img id="landingImage" src="https://m.media-amazon.com/images/I/abc.jpg">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonImgFallback.image_url, "https://m.media-amazon.com/images/I/abc.jpg");

const amazonLarge = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>"large": "https://m.media-amazon.com/images/I/large.jpg"`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonLarge.image_url, "https://m.media-amazon.com/images/I/large.jpg");

const amazonMain = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>"mainUrl": "https://m.media-amazon.com/images/I/main.jpg"`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonMain.image_url, "https://m.media-amazon.com/images/I/main.jpg");

const amazonBook = parseAmazon(
  null,
  `<span id="productTitle">Novel</span><img id="imgBlkFront" src="https://m.media-amazon.com/images/I/cover.jpg">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonBook.image_url, "https://m.media-amazon.com/images/I/cover.jpg");

const amazonKindle = parseAmazon(
  null,
  `<span id="productTitle">Ebook</span><img id="ebooksImgBlkFront" src="https://m.media-amazon.com/images/I/kindle.jpg">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonKindle.image_url, "https://m.media-amazon.com/images/I/kindle.jpg");

const amazonIv = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><img id="ivLargeImage" src="https://m.media-amazon.com/images/I/iv.jpg">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonIv.image_url, "https://m.media-amazon.com/images/I/iv.jpg");

const amazonAlt = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><div id="altImages"><img src="https://m.media-amazon.com/images/I/alt.jpg"></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonAlt.image_url, "https://m.media-amazon.com/images/I/alt.jpg");

const amazonDyn = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><img data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/dyn.jpg&quot;:[500,500]}">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonDyn.image_url, "https://m.media-amazon.com/images/I/dyn.jpg");

const amazonOld = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><img data-old-hires="https://m.media-amazon.com/images/I/old.jpg?foo=1&amp;bar=2">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonOld.image_url, "https://m.media-amazon.com/images/I/old.jpg?foo=1&bar=2");

const amazonLandAmp = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><img id="landingImage" src="https://m.media-amazon.com/images/I/land.jpg?x=1&amp;y=2">`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonLandAmp.image_url, "https://m.media-amazon.com/images/I/land.jpg?x=1&y=2");

const amazonProto = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>"hiRes": "//m.media-amazon.com/images/I/proto.jpg"`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonProto.image_url, "https://m.media-amazon.com/images/I/proto.jpg");

const amazonHttp = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>"hiRes": "http://m.media-amazon.com/images/I/http.jpg"`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonHttp.image_url, "https://m.media-amazon.com/images/I/http.jpg");

const amazonGifSkip = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>
<img id="landingImage" data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/01RmK+J4pJL._AC_.gif&quot;:[40,60]}">
https://m.media-amazon.com/images/I/71realproduct._AC_SL1500_.jpg`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonGifSkip.image_url, "https://m.media-amazon.com/images/I/71realproduct._AC_SL1500_.jpg");

const amazonRankImage = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>
https://m.media-amazon.com/images/I/81small.jpg
https://m.media-amazon.com/images/I/71hires._AC_SL1500_.jpg`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonRankImage.image_url, "https://m.media-amazon.com/images/I/71hires._AC_SL1500_.jpg");

const shopify = parseShopifyFromHtml(`
<script type="application/json" id="ProductJson-template">
{"title":"Canvas Tote","description":"<p>Durable canvas tote bag built to last</p>","vendor":"Mill Hollow","price":4500,"featured_image":"//cdn.shopify.com/tote.jpg"}
</script>
<script>Shopify.currency = {"active":"USD"}</script>
`);
assert.equal(shopify.title, "Canvas Tote");
assert.equal(shopify.brand, "Mill Hollow");
assert.equal(shopify.price, "45");
assert.equal(shopify.currency, "USD");
assert.equal(shopify.image_url, "https://cdn.shopify.com/tote.jpg");

const ld = parseJsonLdFromHtml(`
<script type="application/ld+json">
{"@type":"Product","name":"Oak Side Table","description":"Solid oak.","brand":{"name":"Hearth Co"},"offers":{"price":"129.00","priceCurrency":"USD"},"image":"https://cdn.example.com/table.jpg"}
</script>
`);
assert.equal(ld.title, "Oak Side Table");
assert.equal(ld.price, "129.00");
assert.equal(ld.brand, "Hearth Co");

const ldGroup = parseJsonLdFromHtml(`
<script type="application/ld+json">
{"@type":"ProductGroup","name":"Crest Hoodie","description":"Soft cotton hoodie.","brand":{"name":"Gymshark | We Do Gym"},"hasVariant":[{"@type":"Product","offers":{"price":40,"priceCurrency":"USD"}}]}
</script>
`);
assert.equal(ldGroup.title, "Crest Hoodie");
assert.equal(ldGroup.price, "40");
assert.equal(ldGroup.currency, "USD");
assert.equal(ldGroup.brand, "Gymshark | We Do Gym");

const ldSkipEmptyOffer = parseJsonLdFromHtml(`
<script type="application/ld+json">
{"@type":"Product","name":"Skip Empty","offers":[{"@type":"Offer"},{"@type":"Offer","price":"49","priceCurrency":"USD"}]}
</script>
`);
assert.equal(ldSkipEmptyOffer.price, "49");
assert.equal(ldSkipEmptyOffer.currency, "USD");

const ldSpec = parseJsonLdFromHtml(`
<script type="application/ld+json">
{"@type":"Product","name":"Spec Price","offers":{"@type":"Offer","priceSpecification":{"price":"12.50","priceCurrency":"USD"}}}
</script>
`);
assert.equal(ldSpec.price, "12.50");
assert.equal(ldSpec.currency, "USD");

const ogTwitter = parseOpenGraphFromHtml(
  `<meta property="og:title" content="Crest Hoodie">
<meta property="og:image" content="http://cdn.shopify.com/hoodie.jpg">
<meta name="twitter:label1" content="Price">
<meta name="twitter:data1" content="$40">
<meta name="twitter:label2" content="Brand">
<meta name="twitter:data2" content="Gymshark">`,
  new URL("https://www.gymshark.com/products/crest"),
);
assert.equal(ogTwitter.price, "40");
assert.equal(ogTwitter.currency, "USD");
assert.equal(ogTwitter.brand, "Gymshark");
assert.equal(ogTwitter.image_url, "https://cdn.shopify.com/hoodie.jpg");

const itempropHtml = `
<div itemprop="name">Walnut Bowl</div>
<meta itemprop="price" content="42">
<meta itemprop="priceCurrency" content="USD">
<meta itemprop="brand" content="Grove">
<meta itemprop="image" content="https://cdn.example.com/bowl.jpg">
<meta itemprop="description" content="Hand-turned walnut.">
`;
const item = parseItempropFromHtml(itempropHtml);
assert.equal(item.title, "Walnut Bowl");
assert.equal(item.price, "42");
assert.equal(item.currency, "USD");
assert.equal(item.brand, "Grove");

const ebay = parseEbayFromHtml(
  `<span id="x-item-title-label">Vintage lamp</span><meta itemprop="price" content="18.50">`,
  new URL("https://www.ebay.com/itm/123"),
);
assert.equal(ebay.title, "Vintage lamp");
assert.equal(ebay.price, "18.5");

const amazonThin = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
const extra = parseJsonLdFromHtml(
  `<script type="application/ld+json">{"@type":"Product","offers":{"price":"99","priceCurrency":"TRY"}}</script>`,
);
assert.equal(amazonThin.title, "Askı");

const amazonPoBrand = parseAmazon(
  null,
  `<span id="productTitle">Askı</span>
<tr id="po-brand"><td></td><td class="a-span9"><span>Acme Co</span></td></tr>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonPoBrand.brand, "Acme Co");

const amazonVisitBrand = parseAmazon(
  null,
  `<span id="productTitle">iPad</span><a href="/stores/page/ABC">x</a><a id="bylineInfo" href="/stores/Apple/page/1">Visit the Apple Store</a>`,
  new URL("https://www.amazon.com/dp/B09G9FPHY6"),
);
assert.equal(amazonVisitBrand.brand, "Apple");

const amazonBrandLabel = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><a id="bylineInfo" href="/Orret-Home/b?field-lbr_brands_browse-bin=Orret+Home">Brand: Orret Home</a>`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonBrandLabel.brand, "Orret Home");

const amazonWhole = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><span class="a-price-whole">249</span>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonWhole.price, "249");

const amazonFrac = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><span class="a-price-whole">249</span><span class="a-price-fraction">99</span>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonFrac.price, "249.99");

const amazonEur = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><span class="a-price-symbol">€</span><span class="a-price-whole">45</span>`,
  new URL("https://www.amazon.de/dp/B0D3HLNGT8"),
);
assert.equal(amazonEur.price, "45");
assert.equal(amazonEur.currency, "EUR");

const amazonCode = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><span class="a-price-whole">12</span>"currencyCode":"JPY"`,
  new URL("https://www.amazon.co.jp/dp/B0D3HLNGT8"),
);
assert.equal(amazonCode.price, "12");
assert.equal(amazonCode.currency, "JPY");

const amazonDisplay = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>"displayPrice":"£19.50"`,
  new URL("https://www.amazon.co.uk/dp/B0D3HLNGT8"),
);
assert.equal(amazonDisplay.price, "19.5");
assert.equal(amazonDisplay.currency, "GBP");
assert.equal(amazonWhole.currency, "TRY");

const amazonTitleAlt = parseAmazon(
  null,
  `<span id="title">  Garden Hose 50 ft  </span>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonTitleAlt.title, "Garden Hose 50 ft");
assert.equal(amazonThin.price, undefined);
assert.equal(extra.price, "99");

const walmart = parseWalmartFromHtml(
  `<h1 id="main-title">Paper Towels</h1><meta itemprop="price" content="12.97">`,
  new URL("https://www.walmart.com/ip/123"),
);
assert.equal(walmart.title, "Paper Towels");
assert.equal(walmart.price, "12.97");
assert.equal(walmart.currency, "USD");

const target = parseTargetFromHtml(
  `<div data-test="product-title">Bath Towel</div><div data-test="product-price">$18.00</div>`,
  new URL("https://www.target.com/p/123"),
);
assert.equal(target.title, "Bath Towel");
assert.equal(target.price, "18");
assert.equal(target.currency, "USD");

const targetBrand = parseTargetFromHtml(
  `<h1 data-test="product-title">Polo</h1>
<div data-test="product-price">$10.95</div>
<a>Shop all The Children's Place</a>
<meta property="og:image" content="https://target.scene7.com/polo.jpg">
<meta property="og:description" content="Short sleeve pique polo for toddlers.">`,
  new URL("https://www.target.com/p/polo/-/A-1"),
);
assert.equal(targetBrand.brand, "The Children's Place");
assert.equal(targetBrand.price, "10.95");
assert.match(targetBrand.description ?? "", /pique polo/);
const targetShell = parseTargetFromHtml(
  `<h1 data-test="product-title">undefined</h1>
<meta property="og:description" content="Read reviews and buy undefined at Target.">`,
  new URL("https://www.target.com/p/up-up-milk/-/A-14733864"),
);
assert.equal(targetShell.title, undefined);
assert.equal(isJunkProductTitle("undefined"), true);

const bestbuy = parseBestBuyFromHtml(
  `<div class="sku-title"><h1>Apple - iPhone 16 128GB - Black</h1></div>
<div class="priceView-customer-price"><span>$829.99</span></div>
<script>"brand":"Apple"</script>
<meta property="og:image" content="https://pisces.bbystatic.com/iphone.jpg">
<meta property="og:description" content="iPhone 16 with A18 chip and Camera Control.">`,
  new URL("https://www.bestbuy.com/site/apple-iphone-16-128gb-black/6566596.p?skuId=6566596"),
);
assert.equal(bestbuy.title, "Apple - iPhone 16 128GB - Black");
assert.equal(bestbuy.price, "829.99");
assert.equal(bestbuy.currency, "USD");
assert.equal(bestbuy.brand, "Apple");
assert.match(bestbuy.description ?? "", /Camera Control/);
assert.equal(isJunkProductTitle("Amazon.com.tr : plastik elbise askisi"), true);
assert.equal(isJunkProductTitle("Orret Home 20 Adet Askı"), false);
assert.equal(isJunkProductTitle("Hang Tight! Routing to checkout..."), true);
assert.equal(isJunkProductTitle("Women's Sweaters, Cardigans And Rollneck Styles | J.Crew"), true);
assert.equal(isJunkProductTitle("Stylish Water Bottles, Travel Mugs, Food Storage, and Backpacks"), true);

assert.equal(
  amazonProductUrl("https://www.amazon.com.tr/gp/aw/d/B0D3HLNGT8")?.href,
  "https://www.amazon.com.tr/dp/B0D3HLNGT8",
);
assert.equal(amazonProductUrl("https://www.amazon.com.tr/s?k=aski")?.searchOnly, true);
assert.equal(amazonProductUrl("https://www.amazon.com.tr/foo?asin=B0D3HLNGT8")?.href, "https://www.amazon.com.tr/dp/B0D3HLNGT8");

const amazonSkipOffscreen = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><span class="a-offscreen">Filtering reviews</span><span class="a-offscreen">$24.00</span>`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonSkipOffscreen.price, "24");
assert.equal(amazonSkipOffscreen.currency, "USD");

const amazonPreferDisplay = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><span class="a-offscreen">$999.00</span>"displayPrice":"$19.99" "priceAmount":19.99`,
  new URL("https://www.amazon.com/dp/B0D3HLNGT8"),
);
assert.equal(amazonPreferDisplay.price, "19.99");

const amazonUnavailableRelated = parseAmazon(
  null,
  `<span id="productTitle">AirPods</span>
<div id="outOfStock">Currently unavailable.</div>
<span class="a-offscreen">$199.00</span>
"priceAmount":199.00 "displayPrice":"$199.00"
<span class="a-price-whole">199</span><span class="a-price-fraction">00</span>`,
  new URL("https://www.amazon.com/dp/B0D1XD1ZV3"),
);
assert.equal(amazonUnavailableRelated.title, "AirPods");
assert.equal(amazonUnavailableRelated.price, undefined);

const amazonUnavailableLdHtml = `<span id="productTitle">AirPods</span>
<div id="outOfStock">Currently unavailable.</div>
<script type="application/ld+json">{"@type":"Product","name":"AirPods","offers":{"@type":"Offer","price":"199.00","priceCurrency":"USD"}}</script>`;
const amazonUnavailableLd = parseAmazon(
  null,
  amazonUnavailableLdHtml,
  new URL("https://www.amazon.com/dp/B0D1XD1ZV3"),
);
assert.equal(amazonUnavailableLd.price, undefined);
const amazonUnavailableMerged = {
  ...amazonUnavailableLd,
  ...parseJsonLdFromHtml(amazonUnavailableLdHtml),
};
assert.equal(amazonUnavailableMerged.price, "199.00");
dropUnavailableAmazonFallbackPrice(
  amazonUnavailableLdHtml,
  new URL("https://www.amazon.com/dp/B0D1XD1ZV3"),
  amazonUnavailableLd,
  amazonUnavailableMerged,
);
assert.equal(amazonUnavailableMerged.price, undefined);
assert.equal(amazonUnavailableMerged.currency, undefined);

const amazonTwisterPrice = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><div class="aok-hidden twister-plus-buying-options-price-data">{"desktop_buybox_group_1":[{"displayPrice":"189,00 TL","priceAmount":189.00,"currencySymbol":"TL"}]}</div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonTwisterPrice.price, "189");
assert.equal(amazonTwisterPrice.currency, "TRY");

const amazonNestedBullet = parseAmazon(
  null,
  `<span id="productTitle">Askı</span><div id="feature-bullets"><span class="a-list-item"><span class="a-text-bold">Kaymaz:</span> Omuz düşmez.</span></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.match(amazonNestedBullet.description ?? "", /Kaymaz/);

const amazonIvThumbs = parseAmazon(
  null,
  `<span id="productTitle">Tote</span><div id="ivThumbs"><img src="https://m.media-amazon.com/images/I/thumb.jpg"></div>`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonIvThumbs.image_url, "https://m.media-amazon.com/images/I/thumb.jpg");

const amazonColorImages = parseAmazon(
  null,
  `<span id="productTitle">Tote</span>colorImages:{"initial":[{"hiRes":"https://m.media-amazon.com/images/I/color.jpg"}]}`,
  new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"),
);
assert.equal(amazonColorImages.image_url, "https://m.media-amazon.com/images/I/color.jpg");

const wallHtml = `<form action="/errors/validateCaptcha"><input type="hidden" name="amzn" value="abc==" /><input type="hidden" name="amzn-r" value="&#047;" /><input name="field-keywords" value="TRBPEU" /></form>`;
assert.equal(isAmazonContinueWall(wallHtml), true);
assert.equal(
  amazonContinueUrl(new URL("https://www.amazon.com.tr/dp/B0D3HLNGT8"), wallHtml)?.href,
  "https://www.amazon.com.tr/errors/validateCaptcha?amzn=abc%3D%3D&amzn-r=%2Fdp%2FB0D3HLNGT8&field-keywords=TRBPEU",
);
assert.equal(isAmazonContinueWall(`<span id="productTitle">Tote</span>${wallHtml}`), false);

const etsy = parseEtsyFromHtml(
  `<h1 data-buy-box-listing-title>Canvas Tote</h1>
<meta property="og:image" content="https://i.etsystatic.com/tote.jpg">
<meta property="product:price:amount" content="32.00">
<meta property="product:price:currency" content="USD">
<a href="https://www.etsy.com/shop/MillHollow">shop</a>
<div id="wt-content-toggle-product-details-read-more">Heavy canvas tote with a boxed base for groceries and markets.</div>`,
  new URL("https://www.etsy.com/listing/1/canvas-tote"),
);
assert.equal(etsy.title, "Canvas Tote");
assert.equal(etsy.price, "32");
assert.equal(etsy.currency, "USD");
assert.equal(etsy.brand, "Mill Hollow");
assert.match(etsy.description ?? "", /Heavy canvas/);
assert.equal(etsy.image_url, "https://i.etsystatic.com/tote.jpg");

const hepsi = parseHepsiburadaFromHtml(
  `<script>"productName":"Pamuk Havlu","brandName":"Evtex","currentPrice":{"value":149.9}</script>
<meta property="og:image" content="https://productimages.hepsiburada.net/towel.jpg">
<div id="productDescriptionContent"><p>500 gsm pamuk havlu, 50x90 cm.</p></div>`,
  new URL("https://www.hepsiburada.com/pamuk-havlu-p-HBV00000"),
);
assert.equal(hepsi.title, "Pamuk Havlu");
assert.equal(hepsi.brand, "Evtex");
assert.equal(hepsi.price, "149.9");
assert.equal(hepsi.currency, "TRY");
assert.match(hepsi.description ?? "", /500 gsm/);

const hepsiClass = parseHepsiburadaFromHtml(
  `<meta property="og:title" content="Slim Askı">
<script>"order_store":"Macromax","order_subtotal":["119.90"]</script>
<div class="sf-ProductDescription productDescriptionContent"><h3>Slim Askı</h3>Ultra ince profili, standart askılara göre daha az yer kaplar.</div>`,
  new URL("https://www.hepsiburada.com/slim-p-HBCV00009J0N8D"),
);
assert.equal(hepsiClass.brand, undefined);
assert.equal(hepsiClass.price, "119.90");
assert.match(hepsiClass.description ?? "", /Ultra ince/);

const hepsiPm = parseHepsiburadaFromHtml(
  `<script>"productName":"ROG Strix G16","brandName":"ASUS","currentPrice":{"value":129999}</script>
<meta property="og:image" content="https://productimages.hepsiburada.net/rog.jpg">
<div id="productDescriptionContent"><p>16 inç oyuncu dizüstü, RTX 5080.</p></div>`,
  new URL("https://www.hepsiburada.com/asus-rog-strix-g16-pm-HBC0000A11T0T"),
);
assert.equal(hepsiPm.title, "ROG Strix G16");
assert.equal(hepsiPm.price, "129999");
assert.equal(hepsiPm.brand, "ASUS");

const hepsiCat = parseHepsiburadaFromHtml(
  `<script>"productName":"Should not parse category"</script>`,
  new URL("https://www.hepsiburada.com/dizustu-bilgisayarlar-c-98"),
);
assert.equal(hepsiCat.title, undefined);

const trendyol = parseTrendyolFromHtml(
  `window.__PRODUCT_DETAIL_APP_INITIAL_STATE__ = {"product":{"name":"Slim Askı 20'li","brand":{"name":"Orret"},"salePrice":189,"images":["https://cdn.dsmcdn.com/aski.jpg"],"description":"Dolap ici slim plastik askı seti, 20 adet."}}`,
  new URL("https://www.trendyol.com/orret/slim-aski-p-123"),
);
assert.equal(trendyol.title, "Slim Askı 20'li");
assert.equal(trendyol.brand, "Orret");
assert.equal(trendyol.price, "189");
assert.equal(trendyol.currency, "TRY");
assert.match(trendyol.image_url ?? "", /dsmcdn/);

const walmartRich = parseWalmartFromHtml(
  `<h1 id="main-title">Paper Towels</h1>
<script>"currentPrice":{"price":12.97},"brand":"Bounty","shortDescription":"\\u003cp\\u003e12 double rolls.\\u003c/p\\u003e","thumbnailUrl":"https://i5.walmartimages.com/towels.jpg"</script>`,
  new URL("https://www.walmart.com/ip/123"),
);
assert.equal(walmartRich.brand, "Bounty");
assert.equal(walmartRich.description, "12 double rolls.");
assert.equal(walmartRich.image_url, "https://i5.walmartimages.com/towels.jpg");

const wayfair = parseWayfairFromHtml(
  `<title>Janosi Design Concord Solid Wood Coffee Table | Wayfair</title>
<meta property="og:title" content="Janosi Design Concord Solid Wood Coffee Table | Wayfair">
<meta property="og:image" content="https://assets.wfcdn.com/table.jpg">
<div data-rtl-id="listingManufacturerName">Janosi Design</div>
{"manufacturerName":"Janosi Design","salePrice":2633}`,
  new URL("https://www.wayfair.com/furniture/pdp/table.html"),
);
assert.equal(wayfair.brand, "Janosi Design");
assert.equal(wayfair.price, "2633");
assert.equal(wayfair.currency, "USD");

const newegg = parseNeweggFromHtml(
  `<meta property="og:title" content="Used - Very Good: ASRock AB350M Pro4 AM4 Micro ATX AMD Motherboard - Newegg.com">
<meta property="og:image" content="https://c1.neweggimages.com/ProductImage/board.jpg">
<div class="price-current_2026"><span class="price-current-label"></span>$<strong>88</strong><sup>.00</sup></div>`,
  new URL("https://www.newegg.com/p/N82E16813157762"),
);
assert.equal(newegg.title, "Used - Very Good: ASRock AB350M Pro4 AM4 Micro ATX AMD Motherboard");
assert.equal(newegg.price, "88");
assert.equal(newegg.currency, "USD");
assert.equal(newegg.brand, "ASRock");
assert.equal(newegg.image_url, "https://c1.neweggimages.com/ProductImage/board.jpg");

const neweggCss = parseNeweggFromHtml(
  `<meta property="og:title" content="ASRock Board - Newegg.com">
<div id="product-overview" class="article"> /* Insert SKU number */ #overview-content {background:#000;} </div>`,
  new URL("https://www.newegg.com/p/N82E16813157762"),
);
assert.equal(neweggCss.description, undefined);

const uniqloOg = parseOpenGraphFromHtml(
  `<meta property="og:title" content="Unisex SUPIMA Cotton T-Shirt | UNIQLO US">
<meta property="og:image" content="https://image.uniqlo.com/tee.jpg">`,
  new URL("https://www.uniqlo.com/us/en/products/E455365-000/00"),
);
assert.equal(cleanProductTitle(uniqloOg.title ?? ""), "Unisex SUPIMA Cotton T-Shirt");
assert.equal(uniqloOg.image_url, "https://image.uniqlo.com/tee.jpg");

const uniqlo = parseUniqloFromHtml(
  `<meta property="og:title" content="Unisex SUPIMA Cotton T-Shirt | UNIQLO US">
<meta property="og:image" content="https://image.uniqlo.com/tee.jpg">
{"prices":{"base":{"currency":{"code":"USD","symbol":"$"},"value":24.9},"promo":null},"shortDescription":"100% SUPIMA cotton with a premium texture."}`,
  new URL("https://www.uniqlo.com/us/en/products/E455365-000/00"),
);
assert.equal(uniqlo.price, "24.9");
assert.equal(uniqlo.currency, "USD");
assert.match(uniqlo.description ?? "", /SUPIMA cotton/);
assert.equal(uniqlo.brand, "Uniqlo");

const uniqloLong = parseUniqloFromHtml(
  `<meta property="og:title" content="Unisex SUPIMA Cotton T-Shirt | UNIQLO US">
{"prices":{"base":{"currency":{"code":"USD","symbol":"$"},"value":14.9},"promo":null},"shortDescription":"Our smooth, premium 100% SUPIMA cotton T-shirt.","longDescription":"- Smooth, pilling-resistant 100% SUPIMA cotton. &lt;br&gt;- Basic design styles alone or layered.","composition":"100% Cotton&lt;br&gt;&lt;br&gt;Imported"}`,
  new URL("https://www.uniqlo.com/us/en/products/E422990-000/00"),
);
assert.match(uniqloLong.description ?? "", /pilling-resistant/);
assert.match(uniqloLong.description ?? "", /100% Cotton/);
assert.equal((uniqloLong.description?.length ?? 0) > 80, true);

const baggu = parseBagguFromHtml(
  `{"text":"Our reusable bag isn't just for the grocery store, it's for everywhere and hauls almost anything."}
{"text":"Holds up to 50lbs "}
{"text":"Sign up for our newsletter"}`,
  new URL("https://www.baggu.com/products/standard-baggu"),
);
assert.match(baggu.description ?? "", /reusable bag/);
assert.match(baggu.description ?? "", /50lbs/);
assert.equal(/newsletter/i.test(baggu.description ?? ""), false);

const cerave = parseCeraveFromHtml(
  `<p class="product-details__price"> $15.99 </p>
<meta property="og:image" content="/-/media/hfc.jpg">`,
  new URL("https://www.cerave.com/skincare/cleansers/hydrating-facial-cleanser"),
);
assert.equal(cerave.price, "15.99");
assert.equal(cerave.currency, "USD");
assert.equal(cerave.brand, "CeraVe");

const ceraveCream = parseCeraveFromHtml(
  `<h1 class="pdp-heading">Moisturizing Cream</h1>
<p class="product-details__price"> $14.99 </p>
<meta name="twitter:image" content="https://www.cerave.com/-/media/cream.jpg">
<div class="product-details__description"><p>Our Moisturizing Cream is a rich, non-greasy moisturizer with ceramides.</p></div>`,
  new URL("https://www.cerave.com/skincare/moisturizers/moisturizing-cream"),
);
assert.equal(ceraveCream.title, "Moisturizing Cream");
assert.equal(ceraveCream.price, "14.99");
assert.match(ceraveCream.description ?? "", /ceramides/);
assert.equal(ceraveCream.image_url, "https://www.cerave.com/-/media/cream.jpg");

const ikeaPip = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">LACK</h1>
<span class="pip-header-section__title--aside">Side table, 21 5/8x21 5/8 "</span>
<span data-testid="price-integer">16</span>
<span data-testid="price-decimal">99</span>
<div class="pip-product-details__description"><p>Easy to assemble. Matches the KALLAX series.</p></div>
<meta property="og:image" content="https://www.ikea.com/us/en/images/lack.jpg">`,
  new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
);
assert.equal(ikeaPip.title, "LACK — Side table, 21 5/8x21 5/8\"");
assert.equal(ikeaPip.price, "16.99");
assert.equal(ikeaPip.brand, "IKEA");
assert.match(ikeaPip.description ?? "", /KALLAX/);

const ikeaBlurb = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">LACK</h1>
<div class="pip-product-details__description"><p>The design of this table makes it easy to use for various needs and to match with other furnishings in your home. Easy to assemble. Matches the KALLAX series.</p></div>`,
  new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
);
assert.equal(/various needs/i.test(ikeaBlurb.description ?? ""), false);
assert.match(ikeaBlurb.description ?? "", /KALLAX/);

const ikeaMatchWell = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">LACK</h1>
<div class="pip-product-details__description"><p>Also matches well with other furnishings in your home. Easy to assemble. Matches the KALLAX series.</p></div>`,
  new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
);
assert.equal(/also matches well/i.test(ikeaMatchWell.description ?? ""), false);
assert.match(ikeaMatchWell.description ?? "", /KALLAX/);

const ikeaCombine = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">LACK</h1>
<div class="pip-product-details__description"><p>Easy to assemble. May be combined with other products in the LACK series. Also matches well with the KALLAX series.</p></div>`,
  new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
);
assert.equal(/may be combined with other/i.test(ikeaCombine.description ?? ""), false);
assert.equal(/also matches well/i.test(ikeaCombine.description ?? ""), false);
assert.match(ikeaCombine.description ?? "", /LACK/);
assert.match(ikeaCombine.description ?? "", /KALLAX/);

const ikeaMeasures = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">LACK</h1>
<div class="pip-product-details__description"><p>Easy to assemble.</p></div>
<div class="pipf-measurements-tab__measurement-list">
<span class="pipf-measurements-tab__measurement-name">Width</span>
<span class="pipf-measurements-tab__measurement-value">21 5/8 "</span>
<span class="pipf-measurements-tab__measurement-name">Height</span>
<span class="pipf-measurements-tab__measurement-value">17 3/4 "</span>
</div>
particleboard Paper foil`,
  new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
);
assert.match(ikeaMeasures.description ?? "", /Width/);
assert.match(ikeaMeasures.description ?? "", /21 5\/8/);
assert.match(ikeaMeasures.description ?? "", /particleboard/);
assert.match(ikeaMeasures.description ?? "", /Easy to assemble/);

const ikeaCat = parseIkeaFromHtml(
  `<h1 class="pip-header-section__title--hero">BILLY Bookcases</h1>`,
  new URL("https://www.ikea.com/us/en/cat/billy-bookcases-58288/"),
);
assert.equal(ikeaCat.title, undefined);

assert.equal(
  isLostProductPage(
    new URL("https://www.ikea.com/us/en/p/billy-bookcase-white-00263850/"),
    new URL("https://www.ikea.com/us/en/cat/billy-bookcases-58288/"),
  ),
  true,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.hepsiburada.com/orret-home-20-adet-elbis-aski-p-HBCV00005QJ3K4"),
    new URL("https://www.hepsiburada.com/elbiseler-c-12087202"),
  ),
  true,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.hepsiburada.com/orret-home-20-adet-elbis-aski-p-HBCV00005QJ3K4"),
    new URL("https://www.hepsiburada.com/orret-home-20-adet-elbis-aski-pm-HBCV00005QJ3K4"),
  ),
  false,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.hepsiburada.com/asus-rog-strix-g16-pm-HBC0000A11T0T"),
    new URL("https://www.hepsiburada.com/dizustu-bilgisayarlar-c-98"),
  ),
  true,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
    new URL("https://www.ikea.com/us/en/p/lack-side-table-white-30449908/"),
  ),
  false,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.gap.com/browse/product.do?pid=700176002"),
    new URL("https://www.gap.com/Asset_Archive/AllBrands/franchiseLandingPages/gap/franchiseLanding-gap-tr.html"),
  ),
  true,
);
assert.equal(
  isLostProductPage(
    new URL("https://www.lululemon.com/en-us/p/align-high-rise-pant-28/_/prod2020012"),
    new URL("https://shop.lululemon.com/"),
  ),
  true,
);

const uniqloLow = parseUniqloFromHtml(
  `<meta property="og:title" content="Unisex SUPIMA Cotton T-Shirt | UNIQLO US">
{"prices":{"base":{"currency":{"code":"USD","symbol":"$"},"value":1.9},"promo":null},"shortDescription":"100% SUPIMA cotton with a premium texture."}`,
  new URL("https://www.uniqlo.com/us/en/products/E422990-000/00"),
);
assert.equal(uniqloLow.price, undefined);
assert.equal(uniqloLow.brand, "Uniqlo");

const nike = parseNikeFromHtml(
  `"fullTitle":"Air Force 1 Low Men's Shoes"
"productDescription":"Comfortable, durable and timeless—it’s number one for a reason."
"subtitle":"Men's Shoes"
"colorDescription":"White/White"
"currentPrice":130
<meta property="og:image" content="https://static.nike.com/af1.jpg">`,
  new URL("https://www.nike.com/t/air-force-1-07-mens-shoes-5QFp5Z/CW2288-111"),
);
assert.equal(nike.title, "Air Force 1 Low Men's Shoes");
assert.equal(nike.price, "130");
assert.equal(nike.currency, "USD");
assert.equal(nike.brand, "Nike");
assert.match(nike.description ?? "", /timeless/);
assert.match(nike.description ?? "", /White\/White/);
assert.equal(nike.image_url, "https://static.nike.com/af1.jpg");

const nikeUk = parseNikeFromHtml(
  `"fullTitle":"Air Force 1 Low Men's Shoes"
"currentPrice":114.95
<meta property="og:image" content="https://static.nike.com/af1.jpg">`,
  new URL("https://www.nike.com/gb/t/air-force-1-07-shoes-5QFp5Z/CW2288-111"),
);
assert.equal(nikeUk.price, "114.95");
assert.equal(nikeUk.currency, "GBP");

const apple = parseAppleFromHtml(
  `<meta property="og:title" content="Buy iPhone 16 - Apple">
<span class="dimensionCapacity">128<small>GB</small></span>
<span class="dimensionColor">Pink</span>
<span class="dimensionColor">Black</span>
<p>6.1-inch display</p>
<p>Camera Control for faster access to photo and video tools</p>
<p>Action button</p>`,
  new URL("https://www.apple.com/shop/buy-iphone/iphone-16"),
);
assert.equal(apple.title, "iPhone 16");
assert.equal(apple.brand, "Apple");
assert.match(apple.description ?? "", /128GB/);
assert.match(apple.description ?? "", /Pink/);
assert.match(apple.description ?? "", /Camera Control/);

assert.equal(isHandEntryHost("www.walmart.com"), true);
assert.equal(isHandEntryHost("www.amazon.com"), false);
assert.equal(isHandEntryHost("www.target.com"), false);

assert.equal(isJunkProductTitle("Products"), true);
assert.equal(isJunkProductTitle("Tasarım Telefon Kılıfları ve Fiyatları"), true);
assert.equal(isJunkProductTitle("Elbiseler 2026 | Kadın Elbise Modelleri"), true);
assert.equal(isJunkProductTitle("3Grid AddToCart Sticky"), true);

assert.equal(isHtmlBotWall(`<title>Robot or human?</title>${"x".repeat(50_000)}`), true);
assert.equal(isHtmlBotWall(`<span id="productTitle">Tote</span> captcha robot check`), false);
assert.equal(
  isHtmlBotWall(`<title>Access to this page has been denied</title><meta name="description" content="px-captcha">`),
  true,
);
assert.equal(isHandEntryHost("www.wayfair.com"), true);
assert.equal(isHandEntryHost("www.newegg.com"), true);
assert.equal(isHandEntryHost("www.adidas.com"), true);
assert.equal(isHandEntryHost("www.sephora.com"), true);
assert.equal(isHandEntryHost("www.nordstrom.com"), true);
assert.equal(isHandEntryHost("www.patagonia.com"), true);
assert.equal(isHandEntryHost("www.costco.com"), true);
assert.equal(isHandEntryHost("www.zara.com"), true);
assert.equal(isHandEntryHost("www.rei.com"), true);
assert.equal(isHandEntryHost("www.hm.com"), true);
assert.equal(isHandEntryHost("www.shein.com"), true);
assert.equal(isHandEntryHost("tr.aliexpress.com"), true);
assert.equal(isHandEntryHost("www.lululemon.com"), true);
assert.equal(isHandEntryHost("www.gymshark.com"), true);
assert.equal(isHandEntryHost("www.hepsiburada.com"), true);
assert.equal(extractFailureCode("www.hepsiburada.com", "no_title"), "blocked_by_site");
assert.equal(extractFailureCode("www.adidas.com", "timeout"), "blocked_by_site");
assert.equal(extractFailureCode("www.amazon.com", "no_title"), "no_title");
assert.equal(isOpenHandEntryReason("invalid_url"), true);
assert.equal(isOpenHandEntryReason("blocked_address"), true);
assert.equal(isOpenHandEntryReason("too_many_redirects"), true);
assert.equal(isOpenHandEntryReason("thin_listing"), false);
assert.equal(isHtmlBotWall(`<title>Hang Tight! Routing to checkout...</title>${"x".repeat(50)}`), true);
assert.equal(
  isHtmlBotWall(
    `<title>Dress Up America Drum Major Costume for Toddler Boys : Target</title><meta property="og:title" content="Drum Major Costume"><script>captcha</script>${"x".repeat(50_000)}`,
  ),
  false,
);
assert.equal(isJunkProductTitle("Access to this page has been denied"), true);
assert.equal(isJunkProductTitle("Allbirds: Sustainable Men’s Shoes, Wear-All-Day Comfort"), true);
assert.equal(isJunkProductTitle("Allbirds Men's Shoes | Shop Sustainable Footwear for Men"), true);
assert.equal(currencyFromHost("www.amazon.com"), "USD");
assert.equal(currencyFromHost("www.allbirds.com"), "USD");
assert.equal(currencyFromHost("www.amazon.ca"), "CAD");
assert.equal(currencyFromHost("www.amazon.co.uk"), "GBP");
assert.equal(currencyFromHost("www.ikea.com"), "USD");
assert.equal(currencyFromHost("au.keepcup.com"), "AUD");
assert.equal(currencyFromHost("uk.keepcup.com"), "GBP");
assert.equal(currencyFromHost("ca.keepcup.com"), "CAD");
assert.equal(formatShopPrice(501.6), "501.60");
assert.equal(formatShopPrice(130), "130");
assert.equal(formatShopPrice(16.99), "16.99");
assert.equal(pickUniqloAmount(undefined, 1.9), 1.9);
assert.equal(pickUniqloAmount(undefined, 24.9), 24.9);
assert.equal(pickUniqloAmount(19.9, 1.9), 19.9);
assert.equal(safeNextPath(null), "/generate");
assert.equal(safeNextPath("/pricing"), "/pricing");
assert.equal(safeNextPath("/pricing?plan=starter"), "/pricing?plan=starter");
assert.equal(safeNextPath("/pricing?plan=pro"), "/pricing?plan=pro");
assert.equal(safeNextPath("/pricing?plan=evil"), "/pricing");
assert.equal(
  new URL(`https://skupost.com${loginHref("/pricing?plan=starter")}`).searchParams.get("next"),
  "/pricing?plan=starter",
);
assert.equal(
  new URL(`https://skupost.com${loginHref("/pricing?plan=pro")}`).searchParams.get("next"),
  "/pricing?plan=pro",
);
assert.match(loginHref("/pricing?plan=starter"), /next=%2Fpricing%3Fplan%3Dstarter/);
assert.equal(safeNextPath("/settings"), "/settings");
assert.equal(safeNextPath("https://evil.example"), "/generate");

const parrotProduct = {
  title: "Amazon Echo Dot (newest model)",
  description:
    "Play music, audiobooks, and podcasts from Amazon Music, Apple Music, Spotify, and others to get news, weather, and more — all using your voice. Ask Alexa to tell a joke, play a game, or check the time.",
  price: "79.99",
  currency: "USD",
  brand: "Amazon",
  image_url: null,
};
const parrotPosts = {
  product_summary: {
    one_liner: "Echo Dot streams music around the house.",
    audience: "Anyone who wants a small speaker they can talk to.",
    key_benefits: ["Voice playback", "Small speaker", "Works with music apps"],
  },
  reels: [
    {
      hook: "This speaker sits on a shelf and waits for a voice.",
      script: "Say play and it starts the song.",
      on_screen_text: ["Echo Dot"],
      cta: "See the listing",
    },
    {
      hook: "Ask for weather without picking up a phone.",
      script: "One ask, one answer.",
      on_screen_text: ["Ask Alexa"],
      cta: "See the listing",
    },
    {
      hook: "Bluetooth if the big apps are not the point tonight.",
      script: "Pair and play.",
      on_screen_text: ["Bluetooth"],
      cta: "See the listing",
    },
  ],
  carousel: {
    slides: [
      { headline: "Hook", body: "Small speaker" },
      { headline: "Fact", body: "Voice" },
      { headline: "Fact", body: "Apps" },
      { headline: "Fact", body: "Bluetooth" },
      { headline: "CTA", body: "See listing" },
    ],
    caption: "Echo Dot on the shelf. 79.99 USD",
  },
  stories: [
    { idea: "Shelf", text: "Echo Dot" },
    { idea: "Voice", text: "Ask" },
    { idea: "Music", text: "Play" },
    { idea: "Price", text: "79.99" },
    { idea: "CTA", text: "Listing" },
  ],
  captions: [
    {
      platform: "instagram",
      text: "Echo Dot newest model streams music from the big apps. 79.99 USD",
      hashtags: ["echodot", "alexa", "speaker"],
    },
    {
      platform: "tiktok",
      text: "Ask it for a song. 79.99 USD",
      hashtags: ["echodot", "alexa", "speaker"],
    },
  ],
  ad_copy: [
    {
      angle: "dump",
      primary_text:
        "Play music, audiobooks, and podcasts from Amazon Music, Apple Music, Spotify, and others to get news, weather, and more — all using your voice.",
      headline: "Echo Dot",
    },
    {
      angle: "clean",
      primary_text: "A small speaker that takes a voice request. 79.99 USD",
      headline: "Echo Dot",
    },
  ],
};
assert.equal(listingParrot(parrotPosts, parrotProduct), true);
const salvaged = salvageListingParrot(parrotPosts, parrotProduct);
assert.equal(listingParrot(salvaged, parrotProduct), false);
assert.match(salvaged.ad_copy[0].primary_text, /79\.99/);
assert.equal(/Play music, audiobooks, and podcasts from Amazon Music/i.test(salvaged.ad_copy[0].primary_text), false);

assert.equal(shopifyProductHandle("/products/original"), "original");
assert.equal(shopifyProductHandle("/original.html"), "original");
assert.equal(shopifyProductHandle("/collections/original"), undefined);
assert.equal(
  shopifyHandleFromHtml(
    `<a href="/products/mens-tree-runners-mist">Mist</a><a href="/products/mens-tree-runner-nz-medium-grey">Grey</a>`,
    "mens-tree-runners",
  ),
  "mens-tree-runners-mist",
);
assert.equal(
  shopifyHandleFromHtml(`<a href="/products/mens-cruiser-medium-grey">Cruiser</a>`, "mens-tree-runners"),
  "mens-cruiser-medium-grey",
);

const twinAds = structuredClone(parrotPosts);
twinAds.ad_copy = [
  {
    angle: "home",
    primary_text: "Amazon Echo Dot plays music and content at home, talks to Alexa, and extends an existing eero network for 79.99 USD.",
    headline: "Echo Dot",
  },
  {
    angle: "home",
    primary_text: "Amazon Echo Dot plays music and content at home, talks to Alexa, and extends an existing eero network for 79.99 USD.",
    headline: "Echo Dot",
  },
];
const twinSalvaged = salvageListingParrot(twinAds, parrotProduct);
assert.notEqual(twinSalvaged.ad_copy[0].primary_text, twinSalvaged.ad_copy[1].primary_text);
assert.equal(/audiobooks, and podcasts from Amazon Music/i.test(twinSalvaged.ad_copy[1].primary_text), false);
assert.match(twinSalvaged.ad_copy[1].primary_text, /79\.99/);

const clonedLine = structuredClone(parrotPosts);
clonedLine.reels[0].hook = "Amazon Echo Dot is listed at 79.99 USD.";
clonedLine.reels[2].hook = "Amazon Echo Dot is listed at 79.99 USD.";
clonedLine.captions[0].text = "Amazon Echo Dot is listed at 79.99 USD.";
clonedLine.ad_copy[0].primary_text = "Amazon Echo Dot is listed at 79.99 USD.";
const uncloned = salvageListingParrot(clonedLine, parrotProduct);
assert.ok(uncloned.reels[0].hook && uncloned.reels[2].hook);
assert.notEqual(uncloned.captions[0].text, uncloned.ad_copy[0].primary_text);
assert.equal(/is listed at|sits at|the listing puts|listing you pasted|title on the page|comes in Mist|costs 100 USD|Mist pair|Mist colorway|wears Mist|Mist finish/i.test(uncloned.reels[0].hook), false);
clonedLine.reels[0].hook = "Need a few extra minutes in the morning.";
const grounded = salvageListingParrot(clonedLine, parrotProduct);
assert.match(grounded.reels[0].hook, /echo|alexa|speaker|music|dot/i);
const allbirdsProduct = {
  title: "Men's Tree Runner - Mist (White Sole)",
  description:
    "The Allbirds Tree Runner is a breathable and lightweight sneaker made with responsibly sourced eucalyptus tree fiber that feels silky smooth and cool on your skin.",
  price: "100",
  currency: "USD",
  brand: "Allbirds",
  image_url: null,
};
const allbirdsPosts = structuredClone(parrotPosts);
allbirdsPosts.reels[0].hook = "silky smooth cool feel from eucalyptus tree fiber.";
const allbirdsSalvaged = salvageListingParrot(allbirdsPosts, allbirdsProduct);
assert.match(allbirdsSalvaged.reels[0].hook, /tree runner|allbirds|mist/i);
assert.equal(/^silky smooth/i.test(allbirdsSalvaged.reels[0].hook), false);

const nikeProduct = {
  title: "Air Force 1 Low Men's Shoes",
  description: "Comfortable, durable and timeless. The Air Force 1 pairs its classic silhouette with camo.",
  price: "130",
  currency: "USD",
  brand: "Nike",
  image_url: null,
};
const nikePosts = structuredClone(parrotPosts);
nikePosts.reels[1].hook = "The classic silhouette on these men's shoes gets camo for a bold look.";
const nikeSalvaged = salvageListingParrot(nikePosts, nikeProduct);
assert.match(nikeSalvaged.reels[1].hook, /air force|nike/i);
assert.equal(/these men's shoes/i.test(nikeSalvaged.reels[1].hook), false);
nikePosts.captions[0].text = "Comfortable durable timeless in Asparagus Aluminum Phantom Wheat Grass. 130 USD";
const nikeCaps = salvageListingParrot(nikePosts, nikeProduct);
assert.match(nikeCaps.captions[0].text, /air force|nike/i);
assert.match(nikeCaps.captions[0].text, /130/);
assert.equal(/listed use/i.test(nikeCaps.captions[0].text), false);
nikePosts.reels[2].hook = "Air Force 1 Low is named on the page.";
const nikeNamed = salvageListingParrot(nikePosts, nikeProduct);
assert.equal(/named on (the|this) page/i.test(nikeNamed.reels[2].hook), false);
assert.match(nikeNamed.reels[2].hook, /air force|nike|camo/i);
nikePosts.reels[0].hook = "Air Force 1 Low is the product named on this page.";
const nikeNamed2 = salvageListingParrot(nikePosts, nikeProduct);
assert.equal(/named on (the|this) page/i.test(nikeNamed2.reels[0].hook), false);
assert.equal(/is listed at|sits at|the listing puts|listing you pasted|title on the page/i.test(uncloned.captions[0].text), false);
assert.equal(/\d+(?:\.\d+)?\s*(USD)?\s*$/i.test(uncloned.reels[0].hook), false);

const ikeaProduct = {
  title: 'LACK — Side table, 21 5/8x21 5/8"',
  description:
    "Easy to assemble. Width: 21 5/8\". Length: 21 5/8\". Height: 17 3/4\". Particleboard with paper foil. Max load 22 lbs.",
  price: "16.99",
  currency: "USD",
  brand: "IKEA",
  image_url: null,
};
const ikeaPosts = structuredClone(parrotPosts);
ikeaPosts.reels[0].hook = "This LACK Side table measures 21 5/8x21.";
ikeaPosts.reels[1].hook = "Max load on table top: 22 lbs.";
ikeaPosts.reels[2].hook = "LACK Side table does what the listing names.";
const ikeaSalvaged = salvageListingParrot(ikeaPosts, ikeaProduct);
const ikeaHooks = ikeaSalvaged.reels.map((reel) => reel.hook).join(" ");
assert.equal(
  /measures 21|max load|does what the listing names|is listed at|named on the page|energy recovery/i.test(
    ikeaHooks,
  ),
  false,
);
assert.match(ikeaHooks, /lack|ikea|21|22/i);
assert.match(ikeaSalvaged.reels[0].hook, /21\s*5\/8/);

console.log("extract fixtures ok");

