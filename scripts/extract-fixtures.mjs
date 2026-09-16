import assert from "node:assert/strict";
import {
  parseAmazon,
  parseEbayFromHtml,
  parseItempropFromHtml,
  parseShopifyFromHtml,
  parseTargetFromHtml,
  parseWalmartFromHtml,
} from "../lib/extract/sites.ts";
import { parseJsonLdFromHtml } from "../lib/extract/json-ld.ts";
import { amazonProductUrl } from "../lib/extract/amazon-url.ts";

function cleanProductTitle(raw) {
  let title = raw.replace(/\s+/g, " ").trim();
  title = title.replace(/\s+[|\-–—:]\s+(amazon|etsy|ebay|walmart|target|shopify)[^]*$/i, "");
  const colon = title.lastIndexOf(" : ");
  if (colon > 12 && /amazon/i.test(title.slice(colon))) title = title.slice(0, colon).trim();
  return title.trim() || raw.trim();
}

function isJunkProductTitle(title) {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length < 4) return true;
  if (/^amazon(\.[a-z.]+)?\s*[:|]/i.test(t)) return true;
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

const shopify = parseShopifyFromHtml(`
<script type="application/json" id="ProductJson-template">
{"title":"Canvas Tote","description":"<p>Durable canvas tote bag built to last</p>","vendor":"Mill Hollow","price":4500,"featured_image":"//cdn.shopify.com/tote.jpg"}
</script>
`);
assert.equal(shopify.title, "Canvas Tote");
assert.equal(shopify.brand, "Mill Hollow");
assert.equal(shopify.price, "45");
assert.equal(shopify.image_url, "https://cdn.shopify.com/tote.jpg");

const ld = parseJsonLdFromHtml(`
<script type="application/ld+json">
{"@type":"Product","name":"Oak Side Table","description":"Solid oak.","brand":{"name":"Hearth Co"},"offers":{"price":"129.00","priceCurrency":"USD"},"image":"https://cdn.example.com/table.jpg"}
</script>
`);
assert.equal(ld.title, "Oak Side Table");
assert.equal(ld.price, "129.00");
assert.equal(ld.brand, "Hearth Co");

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
assert.equal(isJunkProductTitle("Amazon.com.tr : plastik elbise askisi"), true);
assert.equal(isJunkProductTitle("Orret Home 20 Adet Askı"), false);

assert.equal(
  amazonProductUrl("https://www.amazon.com.tr/gp/aw/d/B0D3HLNGT8")?.href,
  "https://www.amazon.com.tr/dp/B0D3HLNGT8",
);
assert.equal(amazonProductUrl("https://www.amazon.com.tr/s?k=aski")?.searchOnly, true);
assert.equal(
  amazonProductUrl("https://www.amazon.com.tr/foo?asin=B0D3HLNGT8")?.href,
  "https://www.amazon.com.tr/dp/B0D3HLNGT8",
);

console.log("extract fixtures ok");
