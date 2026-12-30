// Vegetable Database

let products = [

    {
        id: 1,
        name: "Tomatoes",
        price: 40,
        image: "🍅",
        category: "other",
        sprite: "0% 0%"
    },

    {
        id: 2,
        name: "Spinach",
        price: 30,
        image: "🥬",
        category: "leafy",
        sprite: "25% 0%"
    },

    {
        id: 3,
        name: "Potatoes",
        price: 35,
        image: "🥔",
        category: "root",
        sprite: "50% 0%"
    },

    {
        id: 4,
        name: "Carrots",
        price: 45,
        image: "🥕",
        category: "root",
        sprite: "75% 0%"
    },

    {
        id: 5,
        name: "Broccoli",
        price: 60,
        image: "🥦",
        category: "other",
        sprite: "100% 0%"
    },

    {
        id: 6,
        name: "Cabbage",
        price: 25,
        image: "🥬",
        category: "leafy",
        sprite: "0% 33.333%"
    },

    {
        id: 7,
        name: "Onions",
        price: 30,
        image: "🧅",
        category: "root",
        sprite: "25% 33.333%"
    },

    {
        id: 8,
        name: "Capsicum",
        price: 55,
        image: "🫑",
        category: "other",
        sprite: "50% 33.333%"
    }

];

let cart = [];
let selectedCategory = "all";
let appliedCoupon = null;
let orderTrackingTimer = null;
let previousOrderStatus = null;
let notificationsEnabled = false;
if ("Notification" in window && Notification.permission === "granted") notificationsEnabled = true;
let recentlyViewed = [];
try { recentlyViewed = JSON.parse(localStorage.getItem("freshBasketRecentlyViewed") || "[]"); if (!Array.isArray(recentlyViewed)) recentlyViewed = []; } catch { recentlyViewed = []; }
const productQuantities = {};
const productWeights = {};
const marketWeights = [[250, "250 g"], [500, "500 g"], [1000, "1 kg"], [2000, "2 kg"]];
let wishlist = [];
try {
    wishlist = JSON.parse(localStorage.getItem("freshBasketWishlist") || "[]");
    if (!Array.isArray(wishlist)) wishlist = [];
} catch (error) {
    wishlist = [];
}
let activeReviewProductId = null;
const formatRupees = value => Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const seasonalVegetables = new Set([
    "Amla", "Cauliflower", "Corn", "Green Papaya", "Jackfruit", "Mustard Greens",
    "Pumpkin", "Spinach", "Tinda", "Zucchini"
]);


// Seasonal theme selection and manual palette override.

const themeToggles = document.querySelectorAll(".theme-toggle");
const themePanel = document.getElementById("themePanel");
const themeSwatches = document.querySelectorAll(".swatch");
const autoThemeButton = document.getElementById("autoSeasonalTheme");
const themeModeLabel = document.getElementById("themeModeLabel");
const seasonalThemes = [
    { months: [11, 0, 1], name: "Winter", theme: "winter" },
    { months: [2, 3], name: "Spring", theme: "forest" },
    { months: [4, 5], name: "Summer", theme: "sunset" },
    { months: [6, 7, 8], name: "Monsoon", theme: "ocean" },
    { months: [9, 10], name: "Autumn", theme: "berry" }
];

function getCurrentSeason() {
    const month = new Date().getMonth();
    return seasonalThemes.find(season => season.months.includes(month)) || seasonalThemes[0];
}

function applyTheme(theme, mode = "manual") {
    const selected = themeSwatches.length
        ? [...themeSwatches].find(swatch => swatch.dataset.theme === theme) || themeSwatches[0]
        : null;
    const activeTheme = selected?.dataset.theme || theme || "forest";
    document.documentElement.dataset.theme = activeTheme;
    updateSeasonalSnow(activeTheme);
    themeSwatches.forEach(swatch => swatch.classList.toggle("active", swatch === selected));
    if (autoThemeButton) autoThemeButton.classList.toggle("active", mode === "auto");
    if (themeModeLabel) {
        const season = getCurrentSeason();
        themeModeLabel.textContent = mode === "auto"
            ? `Automatic · ${season.name}${season.name === "Winter" ? " ❄" : ""} theme`
            : ["winter", "midnight"].includes(activeTheme) ? "Winter palette ❄ selected" : "Manual palette selected";
    }
}

function updateSeasonalSnow(theme) {
    const layer = document.getElementById("seasonalSnowfall");
    if (!layer) return;
    const isWinter = theme === "winter" || theme === "midnight";
    layer.hidden = !isWinter;
    if (!isWinter || layer.childElementCount) return;
    const snowflakeCount = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : window.matchMedia("(max-width: 720px)").matches ? 10 : 22;
    for (let index = 0; index < snowflakeCount; index += 1) {
        const flake = document.createElement("span");
        flake.className = "snowflake";
        flake.textContent = "❄";
        flake.style.setProperty("--snow-left", `${Math.random() * 100}%`);
        flake.style.setProperty("--snow-delay", `${Math.random() * -18}s`);
        flake.style.setProperty("--snow-duration", `${12 + Math.random() * 16}s`);
        flake.style.setProperty("--snow-drift", `${-45 + Math.random() * 90}px`);
        flake.style.setProperty("--snow-size", `${9 + Math.random() * 9}px`);
        layer.appendChild(flake);
    }
}

function applySeasonalTheme() {
    const season = getCurrentSeason();
    localStorage.setItem("freshBasketThemeMode", "auto");
    localStorage.setItem("freshBasketTheme", season.theme);
    applyTheme(season.theme, "auto");
}

themeToggles.forEach(themeToggle => themeToggle.addEventListener("click", () => {
    const isOpen = themePanel.classList.toggle("open");
    themeToggles.forEach(toggle => toggle.setAttribute("aria-expanded", String(isOpen)));
}));

themeSwatches.forEach(swatch => swatch.addEventListener("click", () => {
    localStorage.setItem("freshBasketThemeMode", "manual");
    localStorage.setItem("freshBasketTheme", swatch.dataset.theme);
    applyTheme(swatch.dataset.theme, "manual");
}));

if (autoThemeButton) autoThemeButton.addEventListener("click", applySeasonalTheme);

if (localStorage.getItem("freshBasketWinterDesignMode") !== "v2") {
    localStorage.setItem("freshBasketWinterDesignMode", "v2");
    localStorage.setItem("freshBasketThemeMode", "auto");
}

if (localStorage.getItem("freshBasketThemeMode") === "manual") {
    applyTheme(localStorage.getItem("freshBasketTheme") || "forest", "manual");
} else {
    applySeasonalTheme();
}

window.addEventListener("storage", event => {
    if (event.key === "freshBasketThemeMode" || event.key === "freshBasketTheme") {
        const mode = localStorage.getItem("freshBasketThemeMode") || "auto";
        applyTheme(mode === "auto" ? getCurrentSeason().theme : localStorage.getItem("freshBasketTheme"), mode);
    }
});


function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast.timeout);
    showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), 2200);
}


// Display Products

function sellingPrice(product, grams) {
    return product.pack_prices?.[grams] ?? Math.round(Number(product.price) * grams / 10 + 1e-7) / 100;
}

function getProductWeight(id) {
    return productWeights[id] || 500;
}

function getWeightLabel(grams) {
    return grams % 1000 === 0 ? `${grams / 1000} kg` : `${grams} g`;
}

function weightOptionsMarkup(product) {
    const selected = getProductWeight(product.id);
    return marketWeights.map(([grams, label]) => `<option value="${grams}" ${selected === grams ? "selected" : ""}>${label}</option>`).join("");
}

function setProductWeight(id, grams) {
    const weight = Number(grams);
    if (!marketWeights.some(([value]) => value === weight)) return;
    productWeights[id] = weight;
    const product = products.find(item => item.id === id);
    if (!product) return;
    document.querySelectorAll(`[data-product-weight="${id}"]`).forEach(select => { select.value = String(weight); });
    document.querySelectorAll(`[data-product-selected-price="${id}"]`).forEach(label => {
        label.textContent = `\u20b9${formatRupees(sellingPrice(product, weight))}`;
    });
    const packCount = productQuantities[id] || 1;
    document.querySelectorAll(`[data-product-add="${id}"]`).forEach(button => {
        button.setAttribute("onclick", `addToCart(${id}, ${packCount}, ${weight})`);
    });
}

function displayProducts(data, containerId = "productList") {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = "";
    data.forEach((product, index) => {
        const weight = getProductWeight(product.id);
        const stock = Number(product.stock ?? 1);
        const stockMarkup = stock <= 0
            ? '<span class="stock-badge unavailable">Out of stock</span>'
            : stock <= 10 ? '<span class="stock-badge">Limited stock</span>' : "";
        const imageMarkup = product.sprite
            ? `<div class="catalog-sprite vegetable-motion" style="background-position:${product.sprite};--motion-delay:${(index % 8) * -0.18}s" role="img" aria-label="${product.name}"></div>`
            : product.image_url
                ? `<img class="vegetable-image vegetable-motion" src="${product.image_url}" alt="${product.name}" loading="lazy" onerror="this.closest('.product').remove()" style="--motion-delay:${(index % 8) * -0.18}s">`
                : product.image;
        container.innerHTML += `
            <article class="product" aria-label="${product.name}">
                <div class="product-image">
                    ${imageMarkup}
                    <button class="wishlist-toggle ${wishlist.includes(product.id) ? "saved" : ""}" type="button" aria-label="${wishlist.includes(product.id) ? "Remove from" : "Add to"} wishlist: ${product.name}" aria-pressed="${wishlist.includes(product.id)}" onclick="toggleWishlist(${product.id})">${wishlist.includes(product.id) ? "\u2665" : "\u2661"}</button>
                </div>
                <h3 class="vegetable-name">${product.name}</h3>
                ${stockMarkup}
                <button class="product-details-button" type="button" onclick="openProductDetails(${product.id})">Product details</button>
                <p class="product-market-rate">Market rate <strong>\u20b9${formatRupees(product.price)} / kg</strong></p>
                <div class="product-weight-row">
                    <label for="weight-${containerId}-${product.id}">Weight</label>
                    <select class="product-weight-select" id="weight-${containerId}-${product.id}" data-product-weight="${product.id}" onchange="setProductWeight(${product.id}, this.value)">${weightOptionsMarkup(product)}</select>
                </div>
                <div class="product-quantity">
                    <span>Packs</span>
                    <div class="quantity-stepper">
                        <button type="button" aria-label="Reduce ${product.name} packs" onclick="changeProductQuantity(${product.id}, -1)">\u2212</button>
                        <span data-product-quantity="${product.id}">${productQuantities[product.id] || 1}</span>
                        <button type="button" aria-label="Increase ${product.name} packs" onclick="changeProductQuantity(${product.id}, 1)">+</button>
                    </div>
                </div>
                <div class="product-purchase-row">
                    <span class="product-price" data-product-selected-price="${product.id}">\u20b9${formatRupees(sellingPrice(product, weight))}</span>
                    <button class="product-add-btn" data-product-add="${product.id}" type="button" onclick="addToCart(${product.id}, ${productQuantities[product.id] || 1}, ${weight})" ${stock <= 0 ? "disabled" : ""}>${stock <= 0 ? "Out of stock" : "Add"}</button>
                </div>
            </article>`;
    });
    if (data.length === 0) container.innerHTML = "<p>No vegetables found.</p>";
}

function changeProductQuantity(id, change) {
    productQuantities[id] = Math.max(1, Math.min(99, (productQuantities[id] || 1) + change));
    const weight = getProductWeight(id);
    document.querySelectorAll(`[data-product-quantity="${id}"]`).forEach(label => { label.textContent = productQuantities[id]; });
    document.querySelectorAll(`[data-product-add="${id}"]`).forEach(button => {
        button.setAttribute("onclick", `addToCart(${id}, ${productQuantities[id]}, ${weight})`);
    });
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    })[character]);
}

function toggleWishlist(id) {
    const product = products.find(item => item.id === id);
    if (!product) return;
    wishlist = wishlist.includes(id) ? wishlist.filter(item => item !== id) : [...wishlist, id];
    localStorage.setItem("freshBasketWishlist", JSON.stringify(wishlist));
    showToast(wishlist.includes(id) ? `${product.name} saved to wishlist` : `${product.name} removed from wishlist`);
    renderFilteredProducts();
    renderRecentlyViewed();
    renderWishlistShortcut();
}

async function openProductDetails(id) {
    const product = products.find(item => item.id === id);
    if (!product) return;
    recentlyViewed = [id, ...recentlyViewed.filter(item => item !== id)].slice(0, 8);
    localStorage.setItem("freshBasketRecentlyViewed", JSON.stringify(recentlyViewed));
    renderRecentlyViewed();
    activeReviewProductId = id;
    const image = product.sprite
        ? `<div class="catalog-sprite detail-sprite" style="background-position:${product.sprite}" role="img" aria-label="${escapeHtml(product.name)}"></div>`
        : product.image_url
            ? `<img src="${product.image_url}" alt="${escapeHtml(product.name)}">`
            : `<div class="detail-fallback">${product.image || "🥬"}</div>`;
    document.getElementById("productDetailsContent").innerHTML = `
        <div class="detail-product">
            <div class="detail-product-image">${image}</div>
            <div class="detail-product-copy">
                <p class="section-kicker">Fresh from the market</p>
                <h2>${escapeHtml(product.name)}</h2>
                <p class="detail-price">Market rate: \u20b9${formatRupees(product.price)} / kg</p>
                <p>${escapeHtml(product.description || `Fresh ${product.name.toLowerCase()} selected for your kitchen.`)}</p>
                <div class="product-weight-row detail-weight-row"><label for="detail-weight-${product.id}">Weight</label><select class="product-weight-select" id="detail-weight-${product.id}" data-product-weight="${product.id}" onchange="setProductWeight(${product.id}, this.value)">${weightOptionsMarkup(product)}</select></div>
                <div class="product-quantity detail-quantity">
                    <span>Packs</span>
                    <div class="quantity-stepper">
                        <button type="button" aria-label="Reduce packs" onclick="changeProductQuantity(${product.id}, -1)">\u2212</button>
                        <span data-product-quantity="${product.id}">${productQuantities[product.id] || 1}</span>
                        <button type="button" aria-label="Increase packs" onclick="changeProductQuantity(${product.id}, 1)">+</button>
                    </div>
                </div>
                <p class="detail-selected-price">Selected price: <strong data-product-selected-price="${product.id}">\u20b9${formatRupees(sellingPrice(product, getProductWeight(product.id)))}</strong></p>
                <button class="product-add-btn" data-product-add="${product.id}" type="button" onclick="addToCart(${product.id}, ${productQuantities[product.id] || 1}, ${getProductWeight(product.id)})">Add to cart</button>
            </div>
        </div>`;
    document.getElementById("productDetailsModal").style.display = "flex";
    await loadProductReviews(id);
}

function renderRecentlyViewed() {
    const section = document.getElementById("recentlyViewedSection");
    const items = recentlyViewed.map(id => products.find(product => product.id === id)).filter(Boolean);
    if (!section) return;
    section.hidden = items.length === 0;
    if (items.length) displayProducts(items, "recentProductList");
}

function renderFrequentlyBought() {
    const section = document.getElementById("frequentlyBoughtSection");
    const list = document.getElementById("frequentlyBoughtList");
    if (!section || !list) return;
    const picked = new Set(cart.map(item => item.id));
    const all = products.filter(product => !picked.has(product.id));
    const recommendations = all.slice(0, 4);
    section.hidden = cart.length === 0 || recommendations.length === 0;
    if (recommendations.length) displayProducts(recommendations, "frequentlyBoughtList");
}

function closeProductDetails() {
    document.getElementById("productDetailsModal").style.display = "none";
}

async function loadProductReviews(id) {
    const container = document.getElementById("productReviews");
    container.innerHTML = "<p>Loading reviewsâ€¦</p>";
    try {
        const response = await fetch(`/vegetables/${id}/reviews`);
        const reviews = await response.json();
        if (!response.ok) throw new Error(reviews.error || "Could not load reviews");
        container.innerHTML = reviews.length
            ? reviews.map(review => `<article class="review-item"><strong>${escapeHtml(review.customer_name)}</strong><span class="review-stars" aria-label="${review.rating} out of 5 stars">${"â˜…".repeat(review.rating)}${"â˜†".repeat(5 - review.rating)}</span><p>${escapeHtml(review.comment || "No written comment.")}</p></article>`).join("")
            : "<p>No reviews yet. Be the first to review this vegetable.</p>";
    } catch (error) {
        container.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
    }
}

document.getElementById("reviewForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!activeReviewProductId) return;
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
        const response = await fetch(`/vegetables/${activeReviewProductId}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                rating: Number(document.getElementById("reviewRating").value),
                comment: document.getElementById("reviewComment").value.trim()
            })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not submit review");
        document.getElementById("reviewComment").value = "";
        showToast("Thanks for your review");
        await loadProductReviews(activeReviewProductId);
    } catch (error) {
        showToast(error.message);
        if (/log in/i.test(error.message)) openLogin();
    } finally {
        button.disabled = false;
    }
});

function cartLineTotal(item) {
    return sellingPrice(item, item.weightGrams || 500) * Number(item.quantity || 1);
}

function addToCart(id, quantity = 1, weightGrams = getProductWeight(id)) {
    const product = products.find(item => item.id === id);
    if (!product) return;
    const weight = Number(weightGrams);
    const existing = cart.find(item => item.id === id && Number(item.weightGrams || 500) === weight);
    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({ ...product, quantity, weightGrams: weight });
    }
    if (appliedCoupon) {
        appliedCoupon = null;
        const couponCodeInput = document.getElementById("couponCode");
        const couponMessage = document.getElementById("couponMessage");
        if (couponCodeInput) couponCodeInput.value = "";
        if (couponMessage) couponMessage.textContent = "Reapply your coupon after changing the cart.";
    }
    updateCart();
    showToast(`${quantity} pack${quantity === 1 ? "" : "s"} of ${getWeightLabel(weight)} ${product.name} added to cart`);
}


// Update Cart

function updateCart() {

    let count = 0;

    cart.forEach(item => {
        count += item.quantity;
    });

    document.getElementById("cartCount").innerText = count;
    const mobileCartCount = document.getElementById("mobileCartCount");
    if (mobileCartCount) mobileCartCount.innerText = count;

}


// Show Cart

function showCart() {

    const modal = document.getElementById("cartModal");

    const container = document.getElementById("cartItems");

    let total = 0;

    container.innerHTML = "";

    if (cart.length === 0) {

        container.innerHTML = "<p>Your cart is empty!</p>";

    }

    cart.forEach(item => {

        let subtotal = cartLineTotal(item);

        total += subtotal;

        container.innerHTML += `

            <div class="cart-row">

                <span>
                    ${item.image} ${item.name}
                </span>

                <span>
                    ${getWeightLabel(Number(item.weightGrams || 500))} × ${item.quantity} \u00b7 \u20b9${formatRupees(cartLineTotal(item))}
                </span>

                <button onclick="removeItem(${item.id}, ${Number(item.weightGrams || 500)})">
                    Remove
                </button>

            </div>

        `;

    });

    updateCartTotal(total);
    renderFrequentlyBought();

    modal.style.display = "flex";
    document.body.classList.add("cart-open");

}

document.getElementById("cartModal").addEventListener("click", event => {
    if (event.target === event.currentTarget) closeCart();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && document.body.classList.contains("cart-open")) closeCart();
});

function getDeliveryFee() {
    const selected = document.querySelector('input[name="deliveryType"]:checked');
    return selected && selected.value === "fast" ? 50 : 0;
}


function updateCartTotal(subtotal) {
    const cartSubtotal = subtotal === undefined
        ? cart.reduce((sum, item) => sum + cartLineTotal(item), 0)
        : subtotal;
    const discount = appliedCoupon ? appliedCoupon.discount : 0;
    const deliveryFee = getDeliveryFee();
    const summary = document.getElementById("cartSummary");
    if (summary) {
        summary.innerHTML = `
            <div><span>Subtotal</span><strong>₹${cartSubtotal.toFixed(2)}</strong></div>
            ${discount ? `<div class="discount-line"><span>Coupon (${escapeHtml(appliedCoupon.code)})</span><strong>−₹${discount.toFixed(2)}</strong></div>` : ""}
            <div><span>Delivery</span><strong>${deliveryFee ? `₹${deliveryFee.toFixed(2)}` : "Free"}</strong></div>`;
    }
    document.getElementById("total").innerText = `Total: ₹${Math.max(0, cartSubtotal - discount + deliveryFee).toFixed(2)}`;
}

async function applyCoupon() {
    const code = document.getElementById("couponCode").value.trim().toUpperCase();
    const subtotal = cart.reduce((sum, item) => sum + cartLineTotal(item), 0);
    const message = document.getElementById("couponMessage");
    if (!code) {
        appliedCoupon = null;
        message.textContent = "Enter a coupon code.";
        updateCartTotal(subtotal);
        return;
    }
    try {
        const response = await fetch("/coupons/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, subtotal })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Coupon could not be applied");
        appliedCoupon = { code: data.code, discount: Number(data.discount) };
        message.textContent = `Applied: ${data.description}`;
        updateCartTotal(subtotal);
    } catch (error) {
        appliedCoupon = null;
        message.textContent = error.message;
        updateCartTotal(subtotal);
    }
}
// Remove Cart Item

function removeItem(id, weightGrams) {

    cart = cart.filter(item => item.id !== id || (weightGrams !== undefined && Number(item.weightGrams || 500) !== Number(weightGrams)));

    if (appliedCoupon) {
        appliedCoupon = null;
        document.getElementById("couponCode").value = "";
        document.getElementById("couponMessage").textContent = "Coupon cleared because the cart changed.";
    }

    updateCart();

    showCart();

}


// Close Cart

function closeCart() {
    document.getElementById("cartModal").style.display = "none";
    document.body.classList.remove("cart-open");
}


// Search Products

const searchInput = document.getElementById("headerSearch");
function renderFilteredProducts() {
    const value = vegetableQuery(searchInput.value);
    const priceBand = document.getElementById("priceFilter")?.value || "all";
    const sortOrder = document.getElementById("sort")?.value || "featured";
    const filtered = products.filter(product => {
        const categoryMatches = selectedCategory === "all" ||
            (selectedCategory === "leafy" && product.category === "leafy") ||
            (selectedCategory === "root" && product.category === "root") ||
            (selectedCategory === "fresh" && product.category === "other") ||
            (selectedCategory === "seasonal" && seasonalVegetables.has(product.name)) ||
            (selectedCategory === "wishlist" && wishlist.includes(product.id));
        const priceMatches = priceBand === "all" ||
            (priceBand === "under50" && product.price < 50) ||
            (priceBand === "50to100" && product.price >= 50 && product.price <= 100) ||
            (priceBand === "over100" && product.price > 100);
        return categoryMatches && priceMatches && product.name.toLowerCase().includes(value);
    });
    if (value && sortOrder === "featured") filtered.sort((a,b) => Number(b.name.toLowerCase() === value) - Number(a.name.toLowerCase() === value));
    if (sortOrder === "low") filtered.sort((a, b) => a.price - b.price);
    if (sortOrder === "high") filtered.sort((a, b) => b.price - a.price);
    displayProducts(filtered);
    const resultCount = document.getElementById("mobileResultCount");
    if (resultCount) resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`;
}

function submitVegetableSearch() {
    if (!searchInput.value.trim()) {
        searchInput.focus();
        return;
    }
    searchInput.blur();
    document.getElementById("priceFilter").value = "all";
    filterCategory("all", false);
    document.getElementById("shop").scrollIntoView({behavior:"smooth",block:"start"});
}
const searchSuggestions = document.getElementById("searchSuggestions");

function hideSearchSuggestions() {
    searchSuggestions.hidden = true;
    searchInput.setAttribute("aria-expanded", "false");
}

function renderSearchSuggestions() {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) { hideSearchSuggestions(); return; }
    const matches = products.filter(product => product.name.toLowerCase().includes(query)).slice(0, 6);
    searchSuggestions.innerHTML = matches.length ? matches.map(product => {
        const thumb = product.image_url
            ? `<img src="${escapeHtml(product.image_url)}" alt="" loading="lazy">`
            : `<span aria-hidden="true">${product.image || "🥬"}</span>`;
        return `<button type="button" role="option" aria-selected="false" data-suggestion-id="${product.id}">${thumb}<span>${escapeHtml(product.name)}</span><strong>₹${formatRupees(product.price)}/kg</strong></button>`;
    }).join("") : '<p class="search-no-results">No matching vegetables</p>';
    searchSuggestions.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
}

function chooseSearchSuggestion(id) {
    const product = products.find(item => item.id === Number(id));
    if (!product) return;
    searchInput.value = product.name;
    hideSearchSuggestions();
    document.getElementById("priceFilter").value = "all";
    filterCategory("all", false);
    document.getElementById("shop").scrollIntoView({ behavior: "smooth", block: "start" });
}
searchInput.addEventListener("input", () => {
    renderFilteredProducts();
    renderSearchSuggestions();
});
searchInput.addEventListener("keydown", event => {
    if (event.key === "Escape") { hideSearchSuggestions(); return; }
    if (event.key === "ArrowDown" && !searchSuggestions.hidden) {
        event.preventDefault();
        searchSuggestions.querySelector("button")?.focus();
        return;
    }
    if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        const first = searchSuggestions.querySelector("button");
        if (!searchSuggestions.hidden && first) chooseSearchSuggestion(first.dataset.suggestionId);
        else submitVegetableSearch();
    }
});
searchSuggestions.addEventListener("click", event => {
    const option = event.target.closest("[data-suggestion-id]");
    if (option) chooseSearchSuggestion(option.dataset.suggestionId);
});
document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".header-search")) hideSearchSuggestions();
});
searchSuggestions.addEventListener("keydown", event => {
    const options = [...searchSuggestions.querySelectorAll("button[data-suggestion-id]")];
    const current = options.indexOf(document.activeElement);
    if (event.key === "Escape") {
        event.preventDefault();
        hideSearchSuggestions();
        searchInput.focus();
    } else if (event.key === "ArrowDown" && current < options.length - 1) {
        event.preventDefault();
        options[current + 1]?.focus();
    } else if (event.key === "ArrowUp") {
        event.preventDefault();
        if (current > 0) options[current - 1].focus();
        else searchInput.focus();
    }
});
document.getElementById("searchButton").addEventListener("click", submitVegetableSearch);
bindVegetableVoice(document.getElementById("voiceSearchButton"), searchInput, submitVegetableSearch, showToast);

const searchPrompts = ["Search vegetables", "Try tomato or spinach", "Find fresh vegetables"];
let searchPromptIndex = 0;
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.setInterval(() => {
        if (document.activeElement === searchInput || searchInput.value) return;
        searchPromptIndex = (searchPromptIndex + 1) % searchPrompts.length;
        searchInput.placeholder = searchPrompts[searchPromptIndex];
    }, 2600);
}

const offerSlides = [...document.querySelectorAll("[data-offer-slide]")];
const offerDots = [...document.querySelectorAll(".offer-dot")];
let activeOfferIndex = 0;
function showOffer(index) {
    if (!offerSlides.length) return;
    activeOfferIndex = (index + offerSlides.length) % offerSlides.length;
    offerSlides.forEach((slide, slideIndex) => {
        const active = slideIndex === activeOfferIndex;
        slide.classList.toggle("is-active", active);
        slide.setAttribute("aria-hidden", String(!active));
    });
    offerDots.forEach((dot, dotIndex) => {
        const active = dotIndex === activeOfferIndex;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-current", String(active));
    });
}
offerDots.forEach((dot, index) => dot.addEventListener("click", () => showOffer(index)));
if (offerSlides.length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.setInterval(() => showOffer(activeOfferIndex + 1), 5000);
}

document.getElementById("priceFilter").addEventListener("change", renderFilteredProducts);
document.getElementById("sort").addEventListener("change", renderFilteredProducts);


// Category Filter

function renderWishlistShortcut() {
    const button = document.getElementById("addWishlistItems");
    if (!button) return;
    const saved = wishlist.map(id => products.find(product => product.id === id)).filter(Boolean);
    const available = saved.filter(product => Number(product.stock ?? 1) > 0).length;
    button.hidden = selectedCategory !== "wishlist";
    button.disabled = available === 0;
    button.textContent = `Add saved to cart (${saved.length})`;
    button.title = available ? `${available} saved item(s) are in stock` : "No saved items are currently in stock";
}

function addWishlistToCart() {
    const saved = wishlist.map(id => products.find(product => product.id === id)).filter(product => product && Number(product.stock ?? 1) > 0);
    if (!saved.length) { showToast("No saved vegetables are in stock right now."); return; }
    for (const product of saved) {
        const weight = getProductWeight(product.id);
        const existing = cart.find(item => item.id === product.id && Number(item.weightGrams || 500) === weight);
        if (existing) existing.quantity += 1;
        else cart.push({ ...product, quantity: 1, weightGrams: weight });
    }
    if (appliedCoupon) {
        appliedCoupon = null;
        const message = document.getElementById("couponMessage");
        if (message) message.textContent = "Reapply your coupon after changing the cart.";
    }
    updateCart();
    showToast(`${saved.length} saved vegetable(s) added to your cart`);
}

function filterCategory(category, scroll = true) {
    selectedCategory = category;
    const categoryNames = ["all", "leafy", "root", "fresh", "seasonal"];
    document.querySelectorAll(".category").forEach((item, index) => {
        item.classList.toggle("active", (item.dataset.category || categoryNames[index]) === category);
    });
    document.querySelectorAll(".mobile-category-nav [data-category]").forEach(item => {
        item.classList.toggle("active", item.dataset.category === category);
    });
    renderFilteredProducts();
    renderWishlistShortcut();
    if (scroll && window.innerWidth > 560) document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
}


let authMode = "login";
let currentCustomer = null;

function updateCustomerButton() {
    const button = document.querySelector(".login-button");
    if (button) button.textContent = currentCustomer ? `Hi, ${currentCustomer.name.split(" ")[0]}` : "Login";
    const wallet = document.getElementById("walletStatus");
    if (wallet) wallet.textContent = currentCustomer ? ` Wallet & rewards: ${currentCustomer.wallet_points || 0} points` : " Wallet & rewards: Sign in to see your points.";
    orderHistoryButton.hidden = !currentCustomer;
    if (!currentCustomer) orderHistoryPanel.hidden = true;
}

async function refreshCustomer() {
    try {
        const response = await fetch("/customer/me", { credentials: "same-origin" });
        const data = await response.json();
        currentCustomer = data.customer;
        updateCustomerButton();
    } catch {}
}

const orderHistoryButton = document.getElementById("viewOrderHistoryButton");
const orderHistoryPanel = document.getElementById("orderHistoryPanel");
const orderHistoryList = document.getElementById("orderHistoryList");
let customerOrders = [];

function renderCustomerOrders(orders) {
    customerOrders = orders;
    if (!orders.length) {
        orderHistoryList.innerHTML = '<p class="order-history-empty">No orders yet. Your placed orders will appear here.</p>';
        return;
    }
    orderHistoryList.innerHTML = orders.map(order => {
        const date = order.created_at ? new Date(order.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
        const summary = order.items.map(item => `${escapeHtml(item.name)} · ${getWeightLabel(Number(item.weight_grams))} × ${Number(item.quantity)}`).join(", ");
        return `<article class="order-history-card"><div class="order-history-heading"><strong>Order #${Number(order.id)}</strong><span>${escapeHtml(order.status)}</span></div><small>${escapeHtml(date)} · ${escapeHtml(order.estimated_delivery || "Delivery estimate pending")}</small><p>${summary || "Order details unavailable"}</p><div class="order-history-actions"><strong>₹${formatRupees(order.total_amount)}</strong><button type="button" onclick="reorderCustomerOrder(${Number(order.id)})">Reorder</button></div></article>`;
    }).join("");
}

async function openCustomerOrderHistory() {
    if (!currentCustomer) { openLogin(); return; }
    orderHistoryPanel.hidden = false;
    orderHistoryList.textContent = "Loading your orders…";
    orderHistoryButton.disabled = true;
    try {
        const response = await fetch("/orders/mine", { credentials: "same-origin", cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load order history");
        renderCustomerOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (error) {
        orderHistoryList.textContent = error.message;
    } finally {
        orderHistoryButton.disabled = false;
    }
}

function reorderCustomerOrder(orderId) {
    const order = customerOrders.find(item => Number(item.id) === Number(orderId));
    if (!order) return;
    let added = 0;
    let unavailable = 0;
    for (const line of order.items) {
        const product = products.find(item => item.name.toLowerCase() === line.name.toLowerCase());
        if (!product || Number(product.stock ?? 1) <= 0) { unavailable += 1; continue; }
        const weight = Number(line.weight_grams);
        if (![250, 500, 1000, 2000].includes(weight)) { unavailable += 1; continue; }
        const quantity = Math.max(1, Math.min(99, Number(line.quantity) || 1));
        const existing = cart.find(item => item.id === product.id && Number(item.weightGrams || 500) === weight);
        if (existing) existing.quantity += quantity;
        else cart.push({ ...product, quantity, weightGrams: weight });
        added += 1;
    }
    if (!added) { showToast("These items are currently unavailable."); return; }
    if (appliedCoupon) {
        appliedCoupon = null;
        const message = document.getElementById("couponMessage");
        if (message) message.textContent = "Reapply your coupon after changing the cart.";
    }
    updateCart();
    showToast(unavailable ? `Reorder added · ${unavailable} item(s) unavailable` : "Previous order added to your cart");
}

orderHistoryButton.addEventListener("click", openCustomerOrderHistory);

function openLogin() {

    document.getElementById("loginModal").style.display = "flex";

}

function closeLogin() {

    document.getElementById("loginModal").style.display = "none";

}

function setAuthMode(mode) {

    authMode = mode;

    document.getElementById("customerName").hidden =
        mode === "login";

    document.getElementById("customerName").required =
        mode === "signup";

    document.getElementById("authSubmit").innerText =
        mode === "login" ? "Login" : "Create Account";

    document.getElementById("authMessage").innerText = "";

}


// Demo Authentication

document.getElementById("authForm").addEventListener("submit", function(e) {

    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const name = document.getElementById("customerName").value.trim();
    const endpoint = authMode === "signup" ? "/customer/signup" : "/customer/login";

    fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name, email, password })
    })
        .then(async response => {
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || data.message);
            return data;
        })
        .then(data => {
            if (authMode === "signup") {
                showToast(data.message);
                setAuthMode("login");
            } else {
                currentCustomer = data;
                updateCustomerButton();
                showToast("Welcome " + data.name + "!");
                closeLogin();
            }
        })
        .catch(error => {
            document.getElementById("authMessage").innerText = error.message;
        });

});

fetch("/customer/me", { credentials: "same-origin" })
    .then(response => response.json())
    .then(data => {
        currentCustomer = data.customer;
        updateCustomerButton();
    })
    .catch(() => {});


// Checkout and order tracking

let onlineReady = false;
let submittingOrder = false;
const paymentInputs = document.querySelectorAll('input[name="paymentMethod"]');
function updatePaymentNote() {
    const method = document.querySelector('input[name="paymentMethod"]:checked').value;
    document.querySelector(".payment-note").textContent = method === "cod" ?
        "Pay in cash when your order arrives." : onlineReady ?
        "Choose your method on Cashfree. QR availability depends on your device." :
        "Cashfree is not active yet. Cash on delivery is available.";
}
paymentInputs.forEach(input => input.addEventListener("change", updatePaymentNote));
fetch("/payments/config", {cache:"no-store"}).then(r => r.json()).then(config => {
    onlineReady = config.available;
    updatePaymentNote();
}).catch(updatePaymentNote);

function checkout() {
    if (submittingOrder) return;
    const dialog = document.getElementById("checkoutReview");
    const selected = document.querySelector('input[name="paymentMethod"]:checked');
    const action = document.getElementById("reviewAction");
    const cash = selected.value === "cod";
    const pending = currentCustomer && localStorage.getItem("fbPayment-" + currentCustomer.id);
    const switchCash = !cash && !onlineReady;
    const empty = !pending && !cart.length;
    document.getElementById("reviewTitle").textContent = pending ? "Payment status" : selected.nextElementSibling.textContent;
    document.getElementById("reviewTotal").textContent = pending ? "" : document.getElementById("total").textContent;
    document.getElementById("reviewMessage").textContent = pending ? "Verify your previous payment before placing another order." :
        empty ? "Your cart is empty." : document.querySelector(".payment-note").textContent;
    document.getElementById("deliveryDetails").hidden = !!pending || empty || switchCash || !currentCustomer;
    const address = document.getElementById("orderAddress");
    address.value ||= JSON.parse(localStorage.getItem("freshBasketLocation") || "null")?.address || "";
    action.style.display = empty ? "none" : "block";
    action.textContent = pending ? "Check payment" : switchCash ? "Switch to cash on delivery" :
        !currentCustomer ? "Log in to order" : cash ? "Place cash order" : "Pay with Cashfree";
    action.onclick = async () => {
        if (submittingOrder) return;
        if (!pending && switchCash) {
            document.querySelector('input[name="paymentMethod"][value="cod"]').click();
            checkout();
            return;
        }
        if (!currentCustomer) {
            dialog.close();
            closeCart();
            openLogin();
            return;
        }
        const phone = document.getElementById("orderPhone");
        if (!pending && (!phone.reportValidity() || !address.reportValidity())) return;
        submittingOrder = true;
        action.disabled = true;
        try {
            await submitOrder(selected.value, phone.value, address.value.trim(), pending);
        } finally {
            submittingOrder = false;
            action.disabled = false;
        }
    };
    if (!dialog.open) dialog.showModal();
}

async function openCashfree(sessionId) {
    if (!window.Cashfree) await new Promise((resolve,reject) => {
        const sdk = document.createElement("script");
        sdk.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
        sdk.onload = resolve;
        sdk.onerror = () => reject(new Error("Cashfree could not load."));
        document.head.appendChild(sdk);
    });
    return window.Cashfree({mode:"production"}).checkout({paymentSessionId:sessionId, redirectTarget:"_modal"});
}

async function submitOrder(paymentMethod, phone, address, pending) {
    const key = "fbPayment-" + currentCustomer.id;
    const dialog = document.getElementById("checkoutReview");
    const subtotal = cart.reduce((sum, item) => sum + cartLineTotal(item), 0);
    const deliveryType = document.querySelector('input[name="deliveryType"]:checked')?.value || "standard";
    const couponCode = appliedCoupon?.code || "";

    try {
        let data;
        if (!pending) {
            const response = await fetch("/orders", {
                method:"POST", headers:{"Content-Type":"application/json"},
                body:JSON.stringify({
                    phone, items:cart.map(({id, quantity, weightGrams}) => ({id, quantity, weightGrams:weightGrams || 500})),
                    total_amount:Number(subtotal.toFixed(2)),
                    payable:Number((Math.max(0,subtotal-(appliedCoupon?.discount || 0))+getDeliveryFee()).toFixed(2)),
                    delivery_address:address, delivery_type:deliveryType, payment_method:paymentMethod,
                    coupon_code:couponCode, delivery_slot:document.getElementById("deliverySlot").value
                })
            });
            data = await response.json();
            if (!response.ok) throw new Error(data.error || "Checkout failed");
            if (data.payment_session_id) {
                pending = data.ref;
                dialog.close();
                closeCart();
                localStorage.setItem(key,pending);
                await openCashfree(data.payment_session_id);
            }
        }
        if (pending) {
            const response = await fetch("/payments/"+encodeURIComponent(pending)+"/verify", {
                method:"POST", headers:{"Content-Type":"application/json"}, body:"{}"
            });
            data = await response.json();
            if (!response.ok) {
                if (response.status === 409 && confirm("Payment is unconfirmed. Only clear this attempt if you cancelled without paying. Clear attempt?")) localStorage.removeItem(key);
                dialog.close();
                throw new Error(data.error || "Check payment again.");
            }
            localStorage.removeItem(key);
        }
        dialog.close();
        localStorage.setItem("freshBasketLastOrderId", String(data.id));
        cart = [];
        appliedCoupon = null;
        updateCart();
        document.getElementById("couponCode").value = "";
        document.getElementById("couponMessage").textContent = "";
        closeCart();
        document.getElementById("trackingOrderId").value = data.id;
        showToast(`Order #${data.id} placed. ${data.estimated_delivery}.`);
        if (data.reward_points_earned) showToast(`Order #${data.id}: earned ${data.reward_points_earned} reward points!`);
        refreshCustomer();
        await trackOrderById(data.id);
        document.getElementById("orderTracking").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
        if (dialog.open) document.getElementById("reviewMessage").textContent = error.message;
        else showToast(error.message);
        if (error.message.toLowerCase().includes("log in")) { dialog.close(); openLogin(); }
    }
}

async function trackOrderById(orderId) {
    const result = document.getElementById("trackingResult");
    const mapLink = document.getElementById("trackingMapLink");
    if (!orderId) return;
    result.innerHTML = "<p>Loading order statusâ€¦</p>";
    try {
        const response = await fetch(`/track-order/${encodeURIComponent(orderId)}`);
        const order = await response.json();
        if (!response.ok) throw new Error(order.error || "Order not found");
        const status = String(order.status || "Pending");
        const steps = ["Pending", "Confirmed", "Packed", "Out for delivery", "Delivered"];
        const aliases = { accepted: "Confirmed", processing: "Packed", shipped: "Out for delivery" };
        const normalized = aliases[status.toLowerCase()] || status;
        if (previousOrderStatus && previousOrderStatus !== status) {
            const message = `Order #${order.order_id}: ${status}`;
            showToast(message);
            if (notificationsEnabled && "Notification" in window && Notification.permission === "granted") new Notification("FreshBasket order update", { body: message });
        }
        previousOrderStatus = status;
        const activeStep = Math.max(0, steps.findIndex(step => step.toLowerCase() === normalized.toLowerCase()));
        result.innerHTML = `
            <div class="tracking-order-summary"><strong>Order #${order.order_id}</strong><span class="tracking-status">${escapeHtml(status)}</span></div>
            <p>${escapeHtml(order.estimated_delivery || "Delivery estimate is being prepared")} · ${escapeHtml(order.delivery_slot || "asap")}</p>
            <p class="partner-status">🛵 Delivery partner: ${normalized === "Out for delivery" ? "Your order is on its way. Live driver GPS will appear when a courier feed is connected." : normalized === "Delivered" ? "Delivery complete." : "Partner assignment is pending."}</p>
            <ol class="tracking-steps">${steps.map((step, index) => `<li class="${index <= activeStep ? "done" : ""}"><span></span>${step}</li>`).join("")}</ol>
            <p class="tracking-address">Delivering to: ${escapeHtml(order.delivery_address)}</p>
            <iframe class="tracking-map" title="Delivery location map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(order.delivery_address)}&output=embed"></iframe>`;
        mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.delivery_address)}`;
        mapLink.hidden = false;
        if (orderTrackingTimer) window.clearInterval(orderTrackingTimer);
        if (normalized !== "Delivered" && normalized !== "Cancelled") {
            orderTrackingTimer = window.setInterval(() => trackOrderById(orderId), 15000);
        }
    } catch (error) {
        result.innerHTML = `<p class="tracking-error">${escapeHtml(error.message)}</p>`;
        mapLink.hidden = true;
        if (orderTrackingTimer) window.clearInterval(orderTrackingTimer);
    }
}

async function enableOrderNotifications() {
    if (!("Notification" in window)) { showToast("This browser does not support notifications."); return; }
    const permission = await Notification.requestPermission();
    notificationsEnabled = permission === "granted";
    showToast(notificationsEnabled ? "Order notifications enabled." : "Please allow notifications in your browser settings.");
    document.getElementById("orderNotificationLabel").textContent = notificationsEnabled ? "Notifications enabled" : "Enable order notifications";
}

function openOrderTracking() {
    document.getElementById("orderTracking").scrollIntoView({ behavior: "smooth", block: "start" });
    const lastOrderId = localStorage.getItem("freshBasketLastOrderId");
    if (lastOrderId) {
        document.getElementById("trackingOrderId").value = lastOrderId;
        trackOrderById(lastOrderId);
    }
}

document.getElementById("trackingForm").addEventListener("submit", event => {
    event.preventDefault();
    const orderId = document.getElementById("trackingOrderId").value.trim();
    localStorage.setItem("freshBasketLastOrderId", orderId);
    trackOrderById(orderId);
});

const savedOrderId = localStorage.getItem("freshBasketLastOrderId");
if (savedOrderId) document.getElementById("trackingOrderId").value = savedOrderId;


// Load products from the Flask/SQLAlchemy backend, with the built-in list as fallback.

const vegetableEmoji = {
    Tomatoes: "🍅",
    Spinach: "🥬",
    Potatoes: "🥔",
    Carrots: "🥕",
    Broccoli: "🥦",
    Cabbage: "🥬",
    Onions: "🧅",
    Capsicum: "🫑"
};

const chartVegetableNames = [
    "Tomato", "Potato", "Onion", "Carrot", "Cauliflower", "Cabbage", "Green Chilli", "Capsicum", "Spinach", "Coriander",
    "Mint", "Fenugreek Leaves", "Drumstick", "Lady Finger", "Peas", "Beans", "Bottle Gourd", "Bitter Gourd", "Ridge Gourd", "Snake Gourd",
    "Pointed Gourd", "Amla", "Brinjal", "Pumpkin", "Beetroot", "Radish", "Sweet Potato", "Yam", "Colocasia", "Raw Banana",
    "Green Papaya", "Jackfruit", "Garlic", "Ginger", "Corn", "Broccoli", "Mushroom", "Cucumber", "Cluster Beans", "Spring Onion",
    "Mustard Greens", "Kohlrabi", "Red Capsicum", "Yellow Capsicum", "Zucchini", "Ash Gourd", "Tinda", "French Beans", "Dill", "Baby Spinach"
];

const catalogPositions = Object.fromEntries(chartVegetableNames.map((name, index) => {
    const column = index % 10;
    const row = Math.floor(index / 10);
    return [name, `${column * (100 / 9)}% ${row * 25}%`];
}));

const chartNameAliases = {
    Tomatoes: "Tomato",
    Potatoes: "Potato",
    Onions: "Onion",
    "Sweet Corn": "Corn"
};

let catalogRequest = 0;
let catalogSnapshot = "";
async function loadProducts() {
    const requestId = ++catalogRequest;
    try {
        const response = await fetch("/vegetables", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load vegetables");
        const vegetables = await response.json();
        if (requestId !== catalogRequest) return;
        const snapshot = JSON.stringify(vegetables);
        if (snapshot === catalogSnapshot) return;
        const byName = new Map(vegetables.map(item => [item.name, item]));
        products = chartVegetableNames.map(name => byName.get(name)).filter(Boolean)
            .map(item => ({ ...item, image: vegetableEmoji[item.name] || "\u{1F96C}", sprite: catalogPositions[item.name] }));
        let changed = false;
        for (const item of cart) {
            const latest = products.find(p => p.id === item.id);
            if (latest && (item.price !== latest.price || JSON.stringify(item.pack_prices) !== JSON.stringify(latest.pack_prices))) {
                item.pack_prices = latest.pack_prices;
                item.price = latest.price;
                changed = true;
            }
        }
        if (changed && appliedCoupon) {
            appliedCoupon = null;
            document.getElementById("couponMessage").textContent = "Prices changed. Apply your coupon again.";
        }
        renderFilteredProducts();
        renderRecentlyViewed();
        const detail = products.find(p => p.id === activeReviewProductId);
        const rate = document.querySelector("#productDetailsContent .detail-price");
        if (detail && rate) {
            rate.textContent = "Market rate: \u20b9" + formatRupees(detail.price) + " / kg";
            setProductWeight(detail.id, getProductWeight(detail.id));
        }
        if (document.getElementById("cartModal").style.display === "flex") showCart();
        if (changed && document.getElementById("checkoutReview").open && !submittingOrder) {
            checkout();
            document.getElementById("reviewMessage").textContent = "Prices changed. Review your new total.";
        }
        catalogSnapshot = snapshot;
    } catch (error) {
        console.warn(error.message);
    }
}

setInterval(() => {
    if (!document.hidden) loadProducts();
}, 10000);

window.addEventListener("storage", event => {
    if (event.key === "freshBasketCatalogUpdatedAt") loadProducts();
});
window.addEventListener("focus", () => {
    if (document.visibilityState === "visible") loadProducts();
});


const heroVegetables = document.querySelectorAll(".hero-art .produce");

heroVegetables.forEach((vegetable, index) => {
    vegetable.style.setProperty("--hero-delay", `${index * -0.35}s`);
});

loadProducts();


function openLocationPicker() {
    document.getElementById("locationModal").style.display = "flex";
    const saved = JSON.parse(localStorage.getItem("freshBasketLocation") || "null");
    if (saved) {
        document.getElementById("locationAddress").value = saved.address || "";
        document.getElementById("locationPincode").value = saved.pincode || "";
    }
    renderSavedLocations();
}


function renderSavedLocations() {
    const container = document.getElementById("savedLocations");
    if (!container) return;
    const addresses = JSON.parse(localStorage.getItem("freshBasketSavedLocations") || "[]");
    if (!addresses.length) {
        container.innerHTML = "";
        return;
    }
    container.innerHTML =
        '<div class="saved-location-title">Saved addresses</div>' +
        addresses.map((location, index) =>
            `<button type="button" class="saved-location" data-location-index="${index}">
                <strong>${location.address}</strong>
                <small>${location.pincode || "Pincode not set"}</small>
            </button>`
        ).join("");
}


function closeLocationPicker() {
    document.getElementById("locationModal").style.display = "none";
}


function saveLocation(location) {
    localStorage.setItem("freshBasketLocation", JSON.stringify(location));
    const savedAddresses = JSON.parse(localStorage.getItem("freshBasketSavedLocations") || "[]");
    const duplicate = savedAddresses.some(item =>
        item.address === location.address && item.pincode === location.pincode
    );
    if (!duplicate) {
        savedAddresses.unshift(location);
        localStorage.setItem(
            "freshBasketSavedLocations",
            JSON.stringify(savedAddresses.slice(0, 5))
        );
    }
    renderSavedLocations();
    const label = location.address || "Set location";
    document.getElementById("headerLocation").textContent =
        location.pincode ? `${location.address} · ${location.pincode}` : label;
    const mapLink = document.getElementById("locationMapLink");
    const shareLinkButton = document.getElementById("copyDeliveryLink");
    if (shareLinkButton) shareLinkButton.hidden = false;
    if (mapLink) {
        const mapQuery = location.latitude != null && location.longitude != null
            ? `${location.latitude},${location.longitude}`
            : [location.address, location.pincode].filter(Boolean).join(" ");
        mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
        mapLink.hidden = !mapQuery;
    }

    fetch("/delivery-location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(location)
    }).catch(() => {});

    if (location.latitude != null && location.longitude != null) {
        updateDeliveryEta(location.latitude, location.longitude);
    }
}

async function copyDeliveryLocationLink() {
    const selected = JSON.parse(localStorage.getItem("freshBasketLocation") || "null");
    if (!selected?.address) {
        document.getElementById("locationMessage").textContent = "Set a delivery location first.";
        return;
    }
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set("delivery_location", selected.address);
    if (selected.pincode) shareUrl.searchParams.set("delivery_pincode", selected.pincode);
    else shareUrl.searchParams.delete("delivery_pincode");
    if (selected.latitude != null && selected.longitude != null) {
        shareUrl.searchParams.set("delivery_lat", selected.latitude);
        shareUrl.searchParams.set("delivery_lon", selected.longitude);
    } else {
        shareUrl.searchParams.delete("delivery_lat");
        shareUrl.searchParams.delete("delivery_lon");
    }
    try {
        await navigator.clipboard.writeText(shareUrl.toString());
        document.getElementById("locationMessage").textContent = "Delivery link copied.";
    } catch (error) {
        window.prompt("Copy this delivery link:", shareUrl.toString());
    }
}


async function updateDeliveryEta(latitude, longitude) {
    const etaElement = document.getElementById("deliveryEta");
    if (!etaElement) return;

    try {
        const response = await fetch(
            `/delivery/eta?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
        );
        const eta = await response.json();
        if (!response.ok) throw new Error(eta.error || "Could not calculate ETA");
        etaElement.textContent =
            eta.fast_available
                ? `Delivery in ${eta.fast_eta}`
                : `Delivery in ${eta.standard_eta}`;
        const standardLabel = document.getElementById("standardDeliveryLabel");
        const fastLabel = document.getElementById("fastDeliveryLabel");
        const fastInput = document.querySelector('input[name="deliveryType"][value="fast"]');
        if (standardLabel) standardLabel.textContent = `Standard — ${eta.standard_eta} (Free)`;
        if (fastLabel) {
            fastLabel.textContent = eta.fast_available
                ? `Fast — ${eta.fast_eta} (₹50)`
                : "Fast — Not available for this distance";
        }
        if (fastInput) {
            fastInput.disabled = !eta.fast_available;
            if (!eta.fast_available && fastInput.checked) {
                const standardInput = document.querySelector('input[name="deliveryType"][value="standard"]');
                if (standardInput) standardInput.checked = true;
            }
        }
    } catch (error) {
        etaElement.textContent = "";
    }
}


async function useCurrentLocation() {
    const message = document.getElementById("locationMessage");
    if (!navigator.geolocation) {
        message.textContent = "Current location is not supported by this browser.";
        return;
    }

    if (window.liveLocationWatchId !== undefined) {
        navigator.geolocation.clearWatch(window.liveLocationWatchId);
    }

    message.textContent = "Live location on — detecting...";
    const liveButtonText = document.getElementById("liveLocationButtonText");
    if (liveButtonText) liveButtonText.textContent = "● Live location on";
    let lastReverseGeocodeAt = 0;
    let reverseGeocodeInProgress = false;

    const applyPosition = async position => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        const now = Date.now();
        if (reverseGeocodeInProgress || now - lastReverseGeocodeAt < 5000) {
            updateDeliveryEta(latitude, longitude);
            return;
        }

        reverseGeocodeInProgress = true;
        lastReverseGeocodeAt = now;
        let location;
        try {
            const response = await fetch(
                `/locations/reverse-geocode?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
            );
            const reversed = await response.json();
            if (!response.ok) throw new Error(reversed.error || "Could not determine address");
            location = {
                address: reversed.address || reversed.display_name || `Current location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
                pincode: reversed.pincode || document.getElementById("locationPincode").value.trim(),
                latitude,
                longitude
            };
        } catch (error) {
            location = {
                address: `Current location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
                pincode: document.getElementById("locationPincode").value.trim(),
                latitude,
                longitude
            };
        }
        saveLocation(location);
        document.getElementById("locationAddress").value = location.address;
        document.getElementById("locationPincode").value = location.pincode;
        message.textContent = "Live location on";
        reverseGeocodeInProgress = false;
    };

    window.liveLocationWatchId = navigator.geolocation.watchPosition(
        applyPosition,
        error => {
            message.textContent = error.code === 1
                ? "Location permission denied. Enter address manually."
                : "Could not track live location.";
            const liveButtonText = document.getElementById("liveLocationButtonText");
            if (liveButtonText) liveButtonText.textContent = " Use live location";
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
}


document.getElementById("locationForm").addEventListener("submit", event => {
    event.preventDefault();
    const address = document.getElementById("locationAddress").value.trim();
    const pincode = document.getElementById("locationPincode").value.trim();
    if (!address) return;
    if (pincode && (pincode.length !== 6 || !/^\d{6}$/.test(pincode))) {
        document.getElementById("locationMessage").textContent = "Enter a valid 6-digit pincode.";
        return;
    }
    saveLocation({ address, pincode });
    closeLocationPicker();
    showToast("Delivery location saved");
});


let pincodeLookupRequest = 0;
document.getElementById("locationPincode").addEventListener("input", async event => {
    const pincode = event.target.value.trim();
    const match = document.getElementById("locationMatch");
    const requestId = ++pincodeLookupRequest;
    if (!/^\d{6}$/.test(pincode)) {
        match.textContent = "";
        match.classList.remove("delivery-available");
        return;
    }
    match.textContent = "Checking delivery for this pincode…";
    match.classList.remove("delivery-available");
    try {
        const response = await fetch("/locations/pincode/" + pincode);
        const data = await response.json();
        if (requestId !== pincodeLookupRequest || event.target.value.trim() !== pincode) return;
        if (!response.ok) throw new Error(data.error || "Pincode not found");
        const areas = [...(data.districts || []), ...(data.blocks || [])]
            .filter((value, index, values) => value && values.indexOf(value) === index)
            .slice(0, 5);
        match.textContent = `✓ Delivery available · ${[...areas, data.state].filter(Boolean).join(", ")} · Standard delivery: 1–2 days`;
        match.classList.add("delivery-available");
    } catch (error) {
        if (requestId !== pincodeLookupRequest) return;
        match.textContent = error.message === "Pincode not found"
            ? "We couldn't verify this pincode. Try searching for your area above."
            : error.message;
        match.classList.remove("delivery-available");
    }
});


let locationSearchTimer;
document.getElementById("locationSearch").addEventListener("input", event => {
    window.clearTimeout(locationSearchTimer);
    const query = event.target.value.trim();
    const results = document.getElementById("locationResults");
    if (query.length < 2) {
        results.innerHTML = "";
        return;
    }

    locationSearchTimer = window.setTimeout(async () => {
        try {
            const response = await fetch("/locations/search?q=" + encodeURIComponent(query));
            const locations = await response.json();
            results.innerHTML = locations.map(location => {
                const area = (location.districts || []).slice(0, 2).join(", ");
                return `<button type="button" class="location-result"
                    data-pincode="${location.pincode}" data-area="${area}"
                    data-areas="${encodeURIComponent(JSON.stringify(location.areas || []))}">
                    <strong>${area || location.state} · ${location.pincode}</strong>
                    <small>${location.state}</small>
                </button>`;
            }).join("");
        } catch (error) {
            results.innerHTML = "";
        }
    }, 250);
});


document.getElementById("locationResults").addEventListener("click", async event => {
    const result = event.target.closest(".location-result");
    if (!result) return;
    document.getElementById("locationPincode").value = result.dataset.pincode;
    document.getElementById("locationAddress").value = "";
    const areaResults = document.getElementById("areaResults");
    areaResults.innerHTML = '<div class="saved-location-title">Loading areas...</div>';
    try {
        const response = await fetch("/locations/pincode/" + result.dataset.pincode + "/areas");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Areas not found");
        areaResults.innerHTML = (data.areas || []).map(area =>
            `<button type="button" class="area-result" data-area="${area}">${area}</button>`
        ).join("") || '<div class="saved-location-title">No areas found</div>';
    } catch (error) {
        areaResults.innerHTML = '<div class="saved-location-title">Could not load areas</div>';
    }
});


document.getElementById("areaResults").addEventListener("click", event => {
    const area = event.target.closest(".area-result");
    if (!area) return;
    document.getElementById("locationAddress").value = area.dataset.area;
    document.getElementById("locationResults").innerHTML = "";
    document.getElementById("areaResults").innerHTML = "";
});


document.getElementById("savedLocations").addEventListener("click", event => {
    const saved = event.target.closest(".saved-location");
    if (!saved) return;
    const addresses = JSON.parse(localStorage.getItem("freshBasketSavedLocations") || "[]");
    const location = addresses[Number(saved.dataset.locationIndex)];
    if (!location) return;
    saveLocation(location);
    closeLocationPicker();
});


const deliveryLinkParams = new URLSearchParams(window.location.search);
const linkedAddress = deliveryLinkParams.get("delivery_location");
const linkedPincode = deliveryLinkParams.get("delivery_pincode") || "";
if (linkedAddress && (!linkedPincode || /^\d{6}$/.test(linkedPincode))) {
    const latitudeParam = deliveryLinkParams.get("delivery_lat");
    const longitudeParam = deliveryLinkParams.get("delivery_lon");
    const linkedLatitude = Number(latitudeParam);
    const linkedLongitude = Number(longitudeParam);
    const hasLinkedCoordinates = latitudeParam !== null && longitudeParam !== null &&
        latitudeParam.trim() !== "" && longitudeParam.trim() !== "" &&
        Number.isFinite(linkedLatitude) && Number.isFinite(linkedLongitude);
    saveLocation({
        address: linkedAddress,
        pincode: linkedPincode,
        ...(hasLinkedCoordinates
            ? { latitude: linkedLatitude, longitude: linkedLongitude }
            : {})
    });
}
const savedLocation = JSON.parse(localStorage.getItem("freshBasketLocation") || "null");
if (savedLocation) {
    const shareLinkButton = document.getElementById("copyDeliveryLink");
    if (shareLinkButton) shareLinkButton.hidden = false;
    document.getElementById("headerLocation").textContent =
        savedLocation.pincode
            ? `${savedLocation.address} · ${savedLocation.pincode}`
            : savedLocation.address;
    const locationMapLink = document.getElementById("locationMapLink");
    const savedMapQuery = savedLocation.latitude != null && savedLocation.longitude != null
        ? `${savedLocation.latitude},${savedLocation.longitude}`
        : [savedLocation.address, savedLocation.pincode].filter(Boolean).join(" ");
    if (locationMapLink && savedMapQuery) {
        locationMapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(savedMapQuery)}`;
        locationMapLink.hidden = false;
    }
    if (savedLocation.latitude != null && savedLocation.longitude != null) {
        updateDeliveryEta(savedLocation.latitude, savedLocation.longitude);
    }
}

if (navigator.geolocation && (!savedLocation || savedLocation.latitude)) {
    if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: "geolocation" }).then(permission => {
            if (permission.state !== "denied") useCurrentLocation();
        }).catch(() => {});
    } else {
        useCurrentLocation();
    }
}

document.addEventListener("pointerdown", (event) => {
    const vegetable = event.target.closest(".vegetable-motion");
    if (!vegetable) return;

    vegetable.classList.remove("touch-active");
    void vegetable.offsetWidth;
    vegetable.classList.add("touch-active");

    window.clearTimeout(vegetable.touchMotionTimer);
    vegetable.touchMotionTimer = window.setTimeout(() => {
        vegetable.classList.remove("touch-active");
    }, 1100);
});

document.querySelectorAll('input[name="deliveryType"]').forEach(option => {
    option.addEventListener("change", () => updateCartTotal());
});







    
// PWA install support for Android Chrome and other supporting browsers.
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js").catch(error => console.warn("FreshBasket offline support unavailable:", error)));
}
const installAppButton = document.getElementById("installAppButton");
let pendingInstallPrompt = null;
window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    pendingInstallPrompt = event;
    if (installAppButton) installAppButton.hidden = false;
});
installAppButton?.addEventListener("click", async () => {
    if (!pendingInstallPrompt) return;
    pendingInstallPrompt.prompt();
    const choice = await pendingInstallPrompt.userChoice;
    pendingInstallPrompt = null;
    if (choice.outcome === "accepted" && installAppButton) installAppButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
    pendingInstallPrompt = null;
    if (installAppButton) installAppButton.hidden = true;
});
