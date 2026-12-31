const BASE_URL = "https://app4.vbo.co.in";

let selectedServices = [];
let availableCities = [];
let availableVehicleTypes = [];
let typingTimer;
let currentCity = null;
let currentVehicleType = "";
let serviceMenuTransitionTimer = null;
let userLocation = null;
let selectedMapLat = null;
let selectedMapLng = null;
let allPartners = [];
let map = null;
let mapSearchBox = null;
let geocoder = null;
let googleMapsReady = false;
let currentMapCenter = null;
let mapControlsBound = false;
let mapFooterCollapseTimer = null;
let mapFooterAutoCollapseLocked = false;
let preferenceSaveTimer = null;

let addressMapLockUntil = 0;
const ADDRESS_MAP_LOCK_MS = 15 * 60 * 1000;

let mapSearchTimer = null;
let mapSearchLastQuery = "";

function stripLeadingPlusCode(address) {
    if (!address) return "";
    return address.replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3},?\s*/i, "").trim();
}

function getDisplayAddress(address) {
    return stripLeadingPlusCode(address) || address || "";
}

function getBookingAddressValue() {
    const addressField = document.getElementById("userAddress");
    const visibleAddress = addressField?.value.trim() || "";
    const rawMapAddress = window.__selectedMapAddressRaw || "";
    const displayMapAddress = window.__selectedMapAddress || "";

    if (rawMapAddress && displayMapAddress && visibleAddress === displayMapAddress) {
        return rawMapAddress;
    }

    return visibleAddress;
}
let pinMotionState = null;

const DEFAULT_CITY = "Rampur";
const DEFAULT_MAP_CENTER = { lat: 28.8029, lng: 79.0250 };
const SAVED_CITY_KEY = "kwikkwashSelectedCity";
const SAVED_VEHICLE_TYPE_KEY = "kwikkwashSelectedVehicleType";
const HOME_CARE_PREVIEW_VALUE = "home care";
const MEMBERSHIP_INTENT_KEY = "kwikkwash_membership_intent";
const pendingRequirementConsents = new Set();
let checkoutQuote = null; let checkoutUseCoins = true; const checkoutQuoteCoinChoices = new WeakMap();
let checkoutMembershipTemplate = null;
let checkoutMembershipEnabled = false;
let checkoutMembershipInitialized = false;
let checkoutMembershipCity = "";
let checkoutAddonSessionId = "";
let checkoutAddonEligibilityKey = "";
let checkoutAddonCacheKey = "";
let checkoutAddonCacheAt = 0;
let checkoutAddonItems = [];
let checkoutAddonSelectedIds = new Set();
let checkoutAddonsExpanded = false;
window.addEventListener("kwikkwash:membership-intent", () => {
    checkoutMembershipTemplate = null;
    checkoutMembershipEnabled = false;
    checkoutMembershipInitialized = false;
});
let lightStyle = [
    { elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#616161" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#f5f5f5" }] },
    { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#bdbdbd" }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#eeeeee" }] },
    { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#757575" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e5e5e5" }] },
    { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#9e9e9e" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
    { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#757575" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#dadada" }] },
    { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#616161" }] },
    { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#9e9e9e" }] },
    { featureType: "transit.line", elementType: "geometry", stylers: [{ color: "#e5e5e5" }] },
    { featureType: "transit.station", elementType: "geometry", stylers: [{ color: "#eeeeee" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9c9c9" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#9e9e9e" }] }
];
let darkStyle = [
    { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
    { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#263c3f" }] },
    { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9a76" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
    { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9ca5b3" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#746855" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#1f2835" }] },
    { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#f3d19c" }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2f3948" }] },
    { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#17263c" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#515c6d" }] },
    { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#17263c" }] }
];

function getFormattedTimestamp() {
    const now = new Date();
    const date = now.toISOString().split("T")[0];
    let hours = now.getHours();
    let minutes = now.getMinutes().toString().padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${date} ${hours}:${minutes} ${ampm}`;
}

function formatTime(time) {
    if (!time) return "";
    const [h, m] = time.split(":");
    let hour = parseInt(h);
    const ampm = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${m} ${ampm}`;
}

function getIcon(service) {
    const s = service.toLowerCase();
    if (s.includes("car")) return "\u{1F697}";
    if (s.includes("bike") || s.includes("motor")) return "\u{1F3CD}\uFE0F";
    if (s.includes("sofa")) return "\u{1F6CB}";
    if (s.includes("clean")) return "\u{1F9FC}";
    if (s.includes("wash")) return "\u{1F4A6}";
    if (s.includes("interior")) return "\u{1F9FD}";
    if (s.includes("exterior")) return "\u{1F699}";
    if (s.includes("polish") || s.includes("wax")) return "\u2728";
    if (s.includes("vacuum")) return "\u{1F9F9}";
    if (s.includes("detailing")) return "\u{1F527}";
    if (s.includes("paint")) return "\u{1F3A8}";
    return "\u2699\uFE0F";
}

function showToast(msg) {
    const existingToast = document.querySelector('.toast');
    if (existingToast) existingToast.remove();
    
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerText = msg;
    document.body.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), 2000);
    }, 4000);
}

function getServiceIconMarkup(service) {
    const s = String(service || "").toLowerCase();
    if (
        s.includes("car") ||
        s.includes("bike") ||
        s.includes("motor") ||
        s.includes("sofa") ||
        s.includes("clean") ||
        s.includes("wash") ||
        s.includes("interior") ||
        s.includes("exterior") ||
        s.includes("polish") ||
        s.includes("wax") ||
        s.includes("vacuum") ||
        s.includes("detailing") ||
        s.includes("paint")
    ) {
        return getIcon(service);
    }

    return "\u{1F698}";
}

function normalizePhoneNumber(phone) {
    return String(phone || "").replace(/\D/g, "").slice(-10);
}

function escapeBookingMarkup(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function normalizedAddressKey(value) {
    return String(value || "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function setBookingAddress(address) {
    const field = document.getElementById("userAddress");
    if (!field || !address) return;
    field.value = address.address || "";
    const lat = Number(address.lat);
    const lng = Number(address.lng);
    const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng);
    selectedMapLat = hasCoordinates ? lat : null;
    selectedMapLng = hasCoordinates ? lng : null;
    window.__selectedMapAddress = address.address || null;
    window.__selectedMapAddressRaw = address.address || null;
    window.__selectedMapCoords = hasCoordinates ? { lat, lng } : null;
}

function renderSavedAddressSuggestions() {
    const container = document.getElementById("savedAddressSuggestions");
    if (!container) return;
    const customer = window.KwikkwashAuth?.getUser?.();
    if (!customer) {
        container.innerHTML = "";
        container.hidden = true;
        return;
    }

    const seen = new Set();
    const addresses = (customer.addresses || []).filter(address => {
        const key = normalizedAddressKey(address.address);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    container.hidden = false;
    container.innerHTML = `
        <div class="saved-address-head">
            <span><i class="fas fa-bookmark"></i> Saved addresses</span>
            <button type="button" id="addSavedAddressBtn"><i class="fas fa-plus"></i> Save new</button>
        </div>
        <div class="saved-address-list">
            ${addresses.map(address => `
                <article class="saved-address-option" data-address-id="${escapeBookingMarkup(address.address_id)}">
                    <button type="button" class="saved-address-select" title="Use this address">
                        <strong>${escapeBookingMarkup(address.label || "Address")}${address.is_default ? `<em>Default</em>` : ""}</strong>
                        <span>${escapeBookingMarkup(address.address)}</span>
                    </button>
                    <div class="saved-address-actions">
                        <button type="button" data-address-edit aria-label="Edit address" title="Edit"><i class="fas fa-pen"></i></button>
                        <button type="button" data-address-delete aria-label="Delete address" title="Delete"><i class="fas fa-trash"></i></button>
                    </div>
                </article>
            `).join("") || `<p class="saved-address-empty">No saved address yet. Save one for faster checkout next time.</p>`}
        </div>
        <div id="savedAddressEditor" class="saved-address-editor"></div>
    `;

    container.querySelectorAll(".saved-address-option").forEach(row => {
        const address = addresses.find(item => item.address_id === row.dataset.addressId);
        row.querySelector(".saved-address-select")?.addEventListener("click", () => {
            setBookingAddress(address);
            container.querySelectorAll(".saved-address-option").forEach(item => item.classList.remove("is-selected"));
            row.classList.add("is-selected");
        });
        row.querySelector("[data-address-edit]")?.addEventListener("click", () => openSavedAddressEditor(address));
        const deleteButton = row.querySelector("[data-address-delete]");
        deleteButton?.addEventListener("click", async () => {
            if (deleteButton.dataset.confirm !== "1") {
                deleteButton.dataset.confirm = "1";
                deleteButton.classList.add("is-confirming");
                deleteButton.innerHTML = `<i class="fas fa-check"></i>`;
                deleteButton.title = "Tap again to delete";
                setTimeout(() => {
                    if (!deleteButton.isConnected) return;
                    deleteButton.dataset.confirm = "";
                    deleteButton.classList.remove("is-confirming");
                    deleteButton.innerHTML = `<i class="fas fa-trash"></i>`;
                    deleteButton.title = "Delete";
                }, 3500);
                return;
            }
            deleteButton.disabled = true;
            try {
                await window.KwikkwashAuth.deleteAddress(address.address_id);
                const field = document.getElementById("userAddress");
                if (normalizedAddressKey(field?.value) === normalizedAddressKey(address.address)) {
                    field.value = "";
                    selectedMapLat = null;
                    selectedMapLng = null;
                }
                showToast("Address deleted");
                renderSavedAddressSuggestions();
            } catch (error) {
                showToast(error.message || "Address could not be deleted");
                deleteButton.disabled = false;
            }
        });
    });
    document.getElementById("addSavedAddressBtn")?.addEventListener("click", () => openSavedAddressEditor(null));
}

function openSavedAddressEditor(address) {
    const editor = document.getElementById("savedAddressEditor");
    const field = document.getElementById("userAddress");
    if (!editor || !field) return;
    const rawLabel = String(address?.label || "Home").trim() || "Home";
    const selectedType = ["Home", "Work"].includes(rawLabel) ? rawLabel : "Other";
    const currentBookingAddress = field.value.trim();
    const initialAddress = address?.address || currentBookingAddress;
    editor.innerHTML = `
        <div class="saved-address-editor-card">
            <div class="saved-address-editor-head">
                <span class="saved-address-editor-icon"><i class="fas ${address ? "fa-pen" : "fa-location-dot"}"></i></span>
                <span><strong>${address ? "Edit saved address" : "Save a new address"}</strong><small>${address ? "Update the label or full address below." : "Keep this address ready for faster checkout next time."}</small></span>
            </div>
            <div class="saved-address-field-group">
                <span class="saved-address-field-label">Address type <small>(this is only a label)</small></span>
                <div class="saved-address-type-options" role="group" aria-label="Address type">
                    ${["Home", "Work", "Other"].map(type => `
                        <button type="button" data-saved-address-type="${type}" class="${selectedType === type ? "is-selected" : ""}" aria-pressed="${selectedType === type ? "true" : "false"}">
                            <i class="fas ${type === "Home" ? "fa-house" : type === "Work" ? "fa-briefcase" : "fa-location-dot"}"></i> ${type}
                        </button>
                    `).join("")}
                </div>
                <div id="savedAddressCustomLabelWrap" class="saved-address-custom-label ${selectedType === "Other" ? "is-visible" : ""}">
                    <label for="savedAddressCustomLabel">Label name</label>
                    <input id="savedAddressCustomLabel" type="text" maxlength="40" value="${escapeBookingMarkup(selectedType === "Other" ? rawLabel : "")}" placeholder="e.g. Parents' house">
                </div>
            </div>
            <div class="saved-address-field-group">
                <label class="saved-address-field-label" for="savedAddressText">Full address</label>
                <textarea id="savedAddressText" rows="3" minlength="10" maxlength="1000" placeholder="House/flat, street, landmark, city, PIN code">${escapeBookingMarkup(initialAddress)}</textarea>
                <small class="saved-address-help">Enter the complete service address - not just Home or Work.</small>
                ${!address && currentBookingAddress ? `<small class="saved-address-prefill"><i class="fas fa-circle-check"></i> Your current booking address is prefilled. Review it before saving.</small>` : ""}
            </div>
            <div class="saved-address-editor-actions">
                <button type="button" id="cancelSavedAddressBtn">Cancel</button>
                <button type="button" id="saveSavedAddressBtn"><i class="fas fa-check"></i> ${address ? "Update address" : "Save address"}</button>
            </div>
        </div>
    `;
    editor.classList.add("is-open");
    let addressType = selectedType;
    const customLabelWrap = document.getElementById("savedAddressCustomLabelWrap");
    editor.querySelectorAll("[data-saved-address-type]").forEach(button => {
        button.onclick = () => {
            addressType = button.dataset.savedAddressType;
            editor.querySelectorAll("[data-saved-address-type]").forEach(item => {
                const isSelected = item === button;
                item.classList.toggle("is-selected", isSelected);
                item.setAttribute("aria-pressed", String(isSelected));
            });
            customLabelWrap.classList.toggle("is-visible", addressType === "Other");
            if (addressType === "Other") document.getElementById("savedAddressCustomLabel").focus();
        };
    });
    setTimeout(() => document.getElementById("savedAddressText")?.focus(), 50);
    document.getElementById("cancelSavedAddressBtn").onclick = () => {
        editor.classList.remove("is-open");
        editor.innerHTML = "";
    };
    document.getElementById("saveSavedAddressBtn").onclick = async event => {
        const button = event.currentTarget;
        const addressTextInput = document.getElementById("savedAddressText");
        const addressText = addressTextInput.value.trim();
        if (addressText.length < 10) {
            showToast("Please enter your complete address");
            addressTextInput.focus();
            return;
        }
        const customLabel = document.getElementById("savedAddressCustomLabel").value.trim();
        const label = addressType === "Other" ? (customLabel || "Other") : addressType;
        const sourceAddress = address?.address || currentBookingAddress;
        const sameAsSource = normalizedAddressKey(addressText) === normalizedAddressKey(sourceAddress);
        const lat = sameAsSource ? (address ? address.lat : selectedMapLat) : null;
        const lng = sameAsSource ? (address ? address.lng : selectedMapLng) : null;
        button.disabled = true;
        try {
            const savedAddress = await window.KwikkwashAuth.saveAddress({
                label,
                address: addressText,
                lat,
                lng,
                is_default: address ? Boolean(address.is_default) : !(window.KwikkwashAuth.getUser()?.addresses || []).length,
            }, address?.address_id || "");
            if (savedAddress) setBookingAddress(savedAddress);
            showToast(address ? "Address updated" : "Address saved");
            renderSavedAddressSuggestions();
        } catch (error) {
            showToast(error.message || "Address could not be saved");
            button.disabled = false;
        }
    };
}

function resetCheckoutQuote() {
    checkoutQuote = null;
}

function resetBookingAddons() {
    checkoutAddonSessionId = "";
    checkoutAddonEligibilityKey = "";
    checkoutAddonCacheKey = "";
    checkoutAddonCacheAt = 0;
    checkoutAddonItems = [];
    checkoutAddonSelectedIds = new Set();
    checkoutAddonsExpanded = false;
    checkoutQuote = null;
}

function syncBookingAddonEligibility(context = getBookingAddonContext()) {
    if (checkoutAddonEligibilityKey && checkoutAddonEligibilityKey !== context.eligibilityKey) {
        if (checkoutAddonSelectedIds.size) showToast("Add-ons refreshed for your new city/service.");
        resetBookingAddons();
    }
    return context;
}

function getPricingBreakdown() {
    const subtotal = selectedServices.reduce((sum, service) => sum + service.price, 0);
    const gst = 0;
    const discount = 0;
    const total = Math.max(subtotal + gst - discount, 0);

    return { subtotal, gst, discount, total };
}

function renderPricingBreakdown() {
    const { subtotal, gst, discount, total } = getPricingBreakdown();
    const subtotalEl = document.getElementById("subtotal");
    const gstEl = document.getElementById("gst");
    const totalEl = document.getElementById("total");
    const discountRow = document.getElementById("discountRow");
    const discountEl = document.getElementById("discount");

    if (subtotalEl) subtotalEl.innerText = subtotal.toFixed(2);
    if (gstEl) gstEl.innerText = gst.toFixed(2);
    if (totalEl) totalEl.innerText = total.toFixed(2);

    if (discountRow && discountEl) {
        discountEl.innerText = discount.toFixed(2);
        discountRow.style.display = discount > 0 ? "flex" : "none";
    }
}

async function checkFirstBookingEligibility(phone) {
    return false;
}

async function loadCheckoutMembershipChoice() {
    const cityDropdown = document.getElementById("cityDropdown");
    const selectedCity = cityDropdown?.value === "Other"
        ? document.getElementById("otherCityInput")?.value.trim()
        : cityDropdown?.value;
    const membershipCity = String(selectedCity || currentCity || "").trim();
    if (checkoutMembershipInitialized && checkoutMembershipCity.toLowerCase() === membershipCity.toLowerCase()) return checkoutMembershipTemplate;
    checkoutMembershipInitialized = true;
    checkoutMembershipCity = membershipCity;
    try {
        const activePath = membershipCity ? `/membership/active?city=${encodeURIComponent(membershipCity)}` : "/membership/active";
        const activeResponse = await window.KwikkwashAuth.authFetch(activePath);
        const activeData = await activeResponse.json().catch(() => ({}));
        if (activeResponse.ok && activeData.card) {
            localStorage.removeItem(MEMBERSHIP_INTENT_KEY);
            checkoutMembershipTemplate = null;
            checkoutMembershipEnabled = false;
            return null;
        }
        const availablePath = membershipCity ? `/membership/available?city=${encodeURIComponent(membershipCity)}` : "/membership/available";
        const availableResponse = await window.KwikkwashAuth.authFetch(availablePath);
        const availableData = await availableResponse.json().catch(() => ({}));
        const plans = availableResponse.ok && Array.isArray(availableData.templates) ? availableData.templates : [];
        const intent = localStorage.getItem(MEMBERSHIP_INTENT_KEY) || "";
        checkoutMembershipTemplate = plans.find(plan => plan.template_id === intent) || plans[0] || null;
        checkoutMembershipEnabled = Boolean(checkoutMembershipTemplate && intent && checkoutMembershipTemplate.template_id === intent);
        return checkoutMembershipTemplate;
    } catch (error) {
        console.warn("Membership option could not be loaded", error);
        checkoutMembershipTemplate = null;
        checkoutMembershipEnabled = false;
        checkoutMembershipCity = membershipCity;
        return null;
    }
}

async function ensureBookingCustomer(phone, deferMembership = false) {
    if (!window.KwikkwashAuth?.requireBookingIdentity) {
        showToast("Verification is loading. Please try again.");
        return null;
    }

    const customer = await window.KwikkwashAuth.requireBookingIdentity(phone);
    if (!customer?.phone_verified) return null;

    await flushPendingRequirementConsents();

    const verifiedPhone = normalizePhoneNumber(customer.phone);
    const phoneField = document.getElementById("userPhone");
    if (phoneField && verifiedPhone) phoneField.value = verifiedPhone;

    scheduleProfilePreferenceSave();
    if (!deferMembership) await loadCheckoutMembershipChoice();
    renderSavedAddressSuggestions();
    return { customer, verifiedPhone };
}

async function flushPendingRequirementConsents() {
    if (!pendingRequirementConsents.size || !window.KwikkwashAuth?.getUser?.() || !window.KwikkwashAuth?.saveRequirementConsents) {
        return;
    }
    try {
        await window.KwikkwashAuth.saveRequirementConsents(Array.from(pendingRequirementConsents));
        pendingRequirementConsents.clear();
    } catch (error) {
        console.warn("Service confirmation could not be saved to profile:", error);
    }
}

function showSlotFullPopup() {
    const popup = document.createElement("div");
    popup.className = "slot-popup";

    popup.innerHTML = `
        <div class="slot-popup-content">
            <div class="slot-popup-icon">&#9888;&#65039;</div>
            <h3>Slot Unavailable</h3>
            <p>This time slot is fully booked.<br>Please choose another slot.</p>
            <button onclick="this.closest('.slot-popup').remove()">OK</button>
        </div>
    `;

    document.body.appendChild(popup);
}

let bookingCapturePromise = null;
function loadBookingCaptureLibrary() {
    if (typeof window.html2canvas === "function") return Promise.resolve(window.html2canvas);
    if (!bookingCapturePromise) {
        bookingCapturePromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
            script.async = true;
            script.onload = () => typeof window.html2canvas === "function" ? resolve(window.html2canvas) : reject(new Error("Capture library unavailable"));
            script.onerror = () => { script.remove(); reject(new Error("Capture library failed to load")); };
            document.head.appendChild(script);
        }).catch(error => { bookingCapturePromise = null; throw error; });
    }
    return bookingCapturePromise;
}

function capturePopup() {
    const popup = document.getElementById("successPopup");
    if (!popup) return;

    loadBookingCaptureLibrary().then(render => render(popup.querySelector(".kw-proof") || popup, {
        scale: 3,
        useCORS: true,
        backgroundColor: "#141414",
        logging: false,
        scrollX: 0,
        scrollY: -window.scrollY
    })).then(canvas => {
        const link = document.createElement("a");
        link.download = "booking-confirmation.png";
        link.href = canvas.toDataURL("image/png", 1.0);
        link.click();
    }).catch(error => { console.error(error); showToast("Could not save confirmation. Please try again."); });
}

function safeServiceDetailsMarkup(value) {
    const source = document.createElement("template"); source.innerHTML = String(value ?? "");
    const output = document.createElement("div");
    const allowed = new Set(["br","b","strong","i","em","u","s","p","div","span","ul","ol","li","h1","h2","h3","h4","h5","h6","hr","small","sup","sub"]);
    const blocked = new Set(["script","style","iframe","object","embed","template","noscript"]);
    function copy(node, target) {
        if (node.nodeType === 3) { target.appendChild(document.createTextNode(node.textContent)); return; }
        if (node.nodeType !== 1 || node.namespaceURI !== "http://www.w3.org/1999/xhtml" || blocked.has(node.localName)) return;
        let parent = target;
        if (allowed.has(node.localName)) { parent = document.createElement(node.localName); target.appendChild(parent); }
        for (const child of node.childNodes) copy(child, parent);
    }
    for (const child of source.content.childNodes) copy(child, output);
    return output.innerHTML;
}
function showInfoModal(title, content) {
    document.getElementById('infoModalTitle').innerText = title || "Service Details";
    const contentDiv = document.getElementById('infoModalBody');
    contentDiv.innerHTML = safeServiceDetailsMarkup(content || "No additional details available");
    document.getElementById('infoModal').classList.add('show');
}

function closeInfoModal() {
    document.getElementById('infoModal').classList.remove('show');
}

document.addEventListener("click", function(e) {
    if (e.target.closest('.info-btn')) {
        e.stopPropagation();
        const btn = e.target.closest('.info-btn');
        showInfoModal(
            (btn.dataset.title || "").replace(/_/g, ' '),
            btn.dataset.content || ""
        );
    }
});

document.addEventListener('click', function(e) {
    const modal = document.getElementById('infoModal');
    if (modal.classList.contains('show') && e.target === modal) {
        closeInfoModal();
    }
});

async function getUserLocation() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(
            pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, maximumAge: 60000, timeout: 7000 }
        );
    });
}

async function fetchCheckoutQuote(membershipEnabled = checkoutMembershipEnabled, commit = true, useCoins = checkoutUseCoins) {
    syncBookingAddonEligibility();
    const { subtotal, gst } = getPricingBreakdown();
    const cityDropdown = document.getElementById("cityDropdown");
    const selectedCity = cityDropdown?.value === "Other"
        ? document.getElementById("otherCityInput")?.value.trim()
        : cityDropdown?.value;
    const response = await window.KwikkwashAuth.authFetch("/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            amount: subtotal,
            gst_amount: gst,
            service_code: selectedServices.map(service => service.code).join(","),
            service_ids: selectedServices.map(service => service.id),
            vehicle_category: selectedServices[0]?.vehicle_category || "",
            city: selectedCity || currentCity || "",
            partner_code: selectedServices[0]?.partner_code || "",
            membership_template_id: membershipEnabled ? checkoutMembershipTemplate?.template_id : null,
            use_coins: useCoins,
            addon_ids: Array.from(checkoutAddonSelectedIds),
        })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not calculate your final bill");
    }
    if (data.payable_total === null || data.payable_total === undefined || data.payable_total === "" || !Number.isFinite(Number(data.payable_total)) || Number(data.payable_total) < 0) throw new Error("Invalid checkout quote"); if (!useCoins && (Number(data.wallet_coins_used ?? NaN) !== 0 || Number(data.coin_discount ?? NaN) !== 0)) throw new Error("Coin preference could not be verified"); checkoutQuoteCoinChoices.set(data, useCoins); if (commit) checkoutQuote = data;
    return data;
}

function isWithinRange(userLat, userLng, partner) {
    if (!partner.office_lat || !partner.office_lng) return false;
    const officeLat = Number(partner.office_lat);
    const officeLng = Number(partner.office_lng);
    const serviceRange = Number(partner.service_range_km || 0);
    const R = 6371;
    const dLat = (officeLat - userLat) * Math.PI / 180;
    const dLng = (officeLng - userLng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(userLat * Math.PI / 180) *
              Math.cos(officeLat * Math.PI / 180) *
              Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance <= serviceRange;
}

async function fetchPublicApi(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch(url, { signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        return { ok: response.ok, status: response.status, data };
    } catch (error) {
        if (controller.signal.aborted) throw new Error("Connection timed out. Please retry.");
        if (navigator.onLine === false) throw new Error("You are offline. Please reconnect.");
        throw error;
    } finally { clearTimeout(timer); }
}
async function fetchAllPartners() {
    try {
        const res = await fetchPublicApi(`${BASE_URL}/kwikkwash/partners/all`);
        if (!res.ok || !Array.isArray(res.data)) throw new Error("Partners temporarily unavailable"); allPartners = res.data;
        return allPartners;
    } catch (error) {
        console.error("Error fetching partners:", error);
        allPartners = [];
        return [];
    }
}

async function fetchCities() {
    const partners = allPartners.length ? allPartners : await fetchAllPartners();
    return [...new Set(partners.map(p => p.city).filter(Boolean))];
}

function normalizeCityName(value) {
    if (!value) return "";

    return value
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/[^a-z]/g, "")
        .replace(/aa/g, "a")
        .replace(/oo/g, "u")
        .replace(/[aeiou]/g, match => {
            if (match === "a" || match === "e" || match === "i" || match === "o" || match === "u") {
                return "a";
            }
            return match;
        });
}

function fuzzyMatchCity(input, cityList) {
    const normalizedInput = normalizeCityName(input);
    if (!normalizedInput || normalizedInput.length < 2) return null;

    for (const city of cityList) {
        const normalizedCity = normalizeCityName(city);
        if (normalizedInput === normalizedCity) {
            return city;
        }
    }

    for (const city of cityList) {
        const normalizedCity = normalizeCityName(city);
        if (
            normalizedCity.includes(normalizedInput) ||
            normalizedInput.includes(normalizedCity)
        ) {
            return city;
        }
    }

    for (const city of cityList) {
        const normalizedCity = normalizeCityName(city);
        if (normalizedCity.length >= 3 && normalizedInput.length >= 3) {
            if (normalizedCity.substring(0, 3) === normalizedInput.substring(0, 3)) {
                return city;
            }
        }
    }

    return null;
}

function resolveKnownCityName(city) {
    if (!city) return null;
    return fuzzyMatchCity(city, availableCities) || city;
}

function getPartnersForCity(city) {
    const resolvedCity = resolveKnownCityName(city);
    const normalizedTarget = normalizeCityName(resolvedCity || city);
    return allPartners.filter(partner => normalizeCityName(partner.city) === normalizedTarget);
}

function getDefaultPartner() {
    return (
        getPartnersForCity(DEFAULT_CITY).find(partner => partner.office_lat && partner.office_lng) ||
        allPartners.find(partner => partner.office_lat && partner.office_lng) ||
        null
    );
}

function getDefaultCoordinates() {
    return { ...DEFAULT_MAP_CENTER };
}

function setOtherCityMode(visible, value = "") {
    const otherInput = document.getElementById("otherCityInput");
    if (!otherInput) return;

    otherInput.style.display = visible ? "block" : "none";
    otherInput.required = visible;
    otherInput.value = value;
}

function setDropdownToCity(city) {
    const dropdown = document.getElementById("cityDropdown");
    if (dropdown) {
        dropdown.value = city;
        updatePageCityFoldSelection();
    }
}

function getSavedConfirmedCity() {
    const savedCity = localStorage.getItem(SAVED_CITY_KEY);
    if (!savedCity) return "";
    if (availableCities.includes(savedCity)) {
        return savedCity;
    }

    localStorage.removeItem(SAVED_CITY_KEY);
    return "";
}

function scheduleProfilePreferenceSave() {
    clearTimeout(preferenceSaveTimer);
    preferenceSaveTimer = setTimeout(async () => {
        const city = getSavedConfirmedCity();
        const vehicleType = getSavedVehicleType();
        if (!city || !vehicleType || !window.KwikkwashAuth?.getUser?.()) return;
        try {
            await window.KwikkwashAuth.savePreferences(city, vehicleType);
        } catch (error) {
            console.warn("Profile preferences could not be saved:", error);
        }
    }, 450);
}

function saveConfirmedCity(city) {
    if (city && availableCities.includes(city)) {
        localStorage.setItem(SAVED_CITY_KEY, city);
    } else {
        localStorage.removeItem(SAVED_CITY_KEY);
    }
    scheduleProfilePreferenceSave();
}

function normalizeVehicleType(value) {
    return String(value || "")
        .replace(/^#/, "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function formatVehicleTypeLabel(value) {
    const normalized = normalizeVehicleType(value);
    if (!normalized) return "";
    return normalized.replace(/\b\w/g, char => char.toUpperCase());
}

function extractVehicleTypeTag(longDetails = "") {
    const lines = String(longDetails || "")
        .split(/\r?\n|<br\s*\/?>/i)
        .map(line => line.trim())
        .filter(Boolean);
    const lastLine = lines[lines.length - 1] || "";

    if (!lastLine.startsWith("#")) {
        return "";
    }

    return normalizeVehicleType(lastLine.slice(1));
}

function getSavedVehicleType() {
    return normalizeVehicleType(localStorage.getItem(SAVED_VEHICLE_TYPE_KEY) || "");
}

function saveVehicleType(vehicleType) {
    const normalized = normalizeVehicleType(vehicleType);
    if (normalized) {
        localStorage.setItem(SAVED_VEHICLE_TYPE_KEY, normalized);
    } else {
        localStorage.removeItem(SAVED_VEHICLE_TYPE_KEY);
    }
    scheduleProfilePreferenceSave();
}

function getVehicleTypesFromServices(services = []) {
    const uniqueTypes = new Set();

    services.forEach(service => {
        const tag = extractVehicleTypeTag(service.long_details);
        if (tag) {
            uniqueTypes.add(tag);
        }
    });

    return Array.from(uniqueTypes).sort((a, b) => a.localeCompare(b));
}

function resolveProCleanSelection(vehicleTypes = [], preferredValue = "") {
    const normalizedValue = normalizeVehicleType(preferredValue);
    if (normalizedValue === HOME_CARE_PREVIEW_VALUE) {
        return HOME_CARE_PREVIEW_VALUE;
    }

    return vehicleTypes.includes(normalizedValue) ? normalizedValue : "";
}

function getPopupServiceGroup(label = "") {
    if (/\bcars?\b/i.test(label)) return "car";
    if (/\bhome(?:[\s-]*care)?\b/i.test(label)) return "home";
    return "other";
}

function setFoldScrollReadiness(selector, isOpen) {
    if (!selector) return;
    if (selector._scrollReadyTimer) clearTimeout(selector._scrollReadyTimer);
    const panel = selector.querySelector(".service-fold-panel");
    if (panel && selector._scrollReadyHandler) {
        panel.removeEventListener("transitionend", selector._scrollReadyHandler);
    }
    selector.classList.remove("is-scroll-ready");

    if (isOpen) {
        const markScrollReady = () => {
            if (selector.classList.contains("is-menu-open")) {
                selector.classList.add("is-scroll-ready");
            }
        };
        selector._scrollReadyHandler = event => {
            if (event.propertyName !== "max-height") return;
            panel.removeEventListener("transitionend", selector._scrollReadyHandler);
            markScrollReady();
        };
        panel?.addEventListener("transitionend", selector._scrollReadyHandler);
        selector._scrollReadyTimer = setTimeout(markScrollReady, 1200);
    }
}

function setPopupCityFoldOpen(isOpen) {
    const selector = document.getElementById("locationPopupCityFold");
    const trigger = document.getElementById("locationPopupCityTrigger");
    if (!selector || !trigger) return;

    selector.classList.toggle("is-menu-open", isOpen);
    setFoldScrollReadiness(selector, isOpen);
    trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    syncPopupActionSparkleTarget();
}

function updatePopupCityFoldSelection() {
    const select = document.getElementById("locationPopupCitySelect");
    const label = document.getElementById("locationPopupCityLabel");
    if (!select || !label) return;

    const selectedOption = select.options[select.selectedIndex];
    label.textContent = select.value && selectedOption ? selectedOption.textContent.trim() : "Select city";

    document.querySelectorAll("#locationPopupCityPanel .city-fold-option").forEach(option => {
        const isSelected = option.dataset.value === select.value;
        option.classList.toggle("is-selected", isSelected);
        option.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
}

function updateLocationPopupFlowState() {
    const citySelect = document.getElementById("locationPopupCitySelect");
    const serviceSelect = document.getElementById("locationPopupVehicleTypeSelect");
    const cityTrigger = document.getElementById("locationPopupCityTrigger");
    const serviceTrigger = document.getElementById("locationPopupServiceTrigger");
    const confirmButton = document.getElementById("confirmCitySelectionBtn");
    if (!citySelect || !serviceSelect) return;

    const hasCity = Boolean(citySelect.value);
    const hasService = hasCity && Boolean(serviceSelect.value);

    if (serviceTrigger) {
        serviceTrigger.disabled = !hasCity;
        serviceTrigger.setAttribute("aria-disabled", hasCity ? "false" : "true");
        if (!hasCity) setPopupServiceFoldOpen(false);
    }
    if (confirmButton) confirmButton.disabled = !hasService;

    syncPopupActionSparkleTarget();

    const cityStep = document.querySelector('[data-progress-step="city"]');
    const serviceStep = document.querySelector('[data-progress-step="service"]');
    const continueStep = document.querySelector('[data-progress-step="continue"]');

    cityStep?.classList.toggle("is-active", !hasCity);
    cityStep?.classList.toggle("is-complete", hasCity);
    serviceStep?.classList.toggle("is-active", hasCity && !hasService);
    serviceStep?.classList.toggle("is-complete", hasService);
    serviceStep?.classList.toggle("is-locked", !hasCity);
    continueStep?.classList.toggle("is-active", hasService);
    continueStep?.classList.toggle("is-locked", !hasService);
}

function syncPopupActionSparkleTarget() {
    const citySelect = document.getElementById("locationPopupCitySelect");
    const serviceSelect = document.getElementById("locationPopupVehicleTypeSelect");
    const citySelector = document.getElementById("locationPopupCityFold");
    const serviceSelector = document.getElementById("locationPopupServiceFold");
    const cityTrigger = document.getElementById("locationPopupCityTrigger");
    const serviceTrigger = document.getElementById("locationPopupServiceTrigger");
    const cityPanel = document.getElementById("locationPopupCityPanel");
    const servicePanel = document.getElementById("locationPopupServicePanel");
    const confirmButton = document.getElementById("confirmCitySelectionBtn");
    if (!citySelect || !serviceSelect) return;

    [cityTrigger, serviceTrigger, cityPanel, servicePanel, confirmButton]
        .forEach(control => control?.classList.remove("is-next-action"));

    const hasCity = Boolean(citySelect.value);
    const hasService = hasCity && Boolean(serviceSelect.value);
    let target = confirmButton;

    if (!hasCity) {
        target = citySelector?.classList.contains("is-menu-open") ? cityPanel : cityTrigger;
    } else if (!hasService) {
        target = serviceSelector?.classList.contains("is-menu-open") ? servicePanel : serviceTrigger;
    }

    target?.classList.add("is-next-action");
}

function renderPopupCityFoldMenu() {
    const select = document.getElementById("locationPopupCitySelect");
    const panel = document.getElementById("locationPopupCityPanel");
    if (!select || !panel) return;

    panel.replaceChildren();
    Array.from(select.options).forEach(nativeOption => {
        if (!nativeOption.value) return;
        const option = document.createElement("button");
        option.type = "button";
        option.className = "service-fold-option city-fold-option";
        option.dataset.value = nativeOption.value;
        option.setAttribute("role", "option");

        const label = document.createElement("span");
        label.textContent = (nativeOption.textContent || "").trim();
        const check = document.createElement("span");
        check.className = "service-fold-option-check";
        check.setAttribute("aria-hidden", "true");
        check.innerHTML = '<i class="fas fa-check"></i>';
        option.append(label, check);
        panel.appendChild(option);
    });

    updatePopupCityFoldSelection();
}

function initPopupCityFoldMenu() {
    const selector = document.getElementById("locationPopupCityFold");
    const trigger = document.getElementById("locationPopupCityTrigger");
    const panel = document.getElementById("locationPopupCityPanel");
    const select = document.getElementById("locationPopupCitySelect");
    if (!selector || !trigger || !panel || !select || selector.dataset.ready === "true") return;

    selector.dataset.ready = "true";
    trigger.addEventListener("click", () => {
        setPopupServiceFoldOpen(false);
        setPopupCityFoldOpen(!selector.classList.contains("is-menu-open"));
    });

    panel.addEventListener("click", event => {
        const option = event.target.closest(".city-fold-option");
        if (!option) return;
        select.value = option.dataset.value;
        updatePopupCityFoldSelection();
        setPopupCityFoldOpen(false);
        select.dispatchEvent(new Event("change", { bubbles: true }));
        updateLocationPopupFlowState();
    });

    document.addEventListener("click", event => {
        if (!selector.contains(event.target)) setPopupCityFoldOpen(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setPopupCityFoldOpen(false);
    });

    renderPopupCityFoldMenu();
    updateLocationPopupFlowState();
}

function setPopupServiceFoldOpen(isOpen) {
    const selector = document.getElementById("locationPopupServiceFold");
    const trigger = document.getElementById("locationPopupServiceTrigger");
    if (!selector || !trigger || (isOpen && trigger.disabled)) return;

    selector.classList.toggle("is-menu-open", isOpen);
    setFoldScrollReadiness(selector, isOpen);
    trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    syncPopupActionSparkleTarget();
}

function setPopupServiceGroupOpen(groupKey) {
    document.querySelectorAll("#locationPopupServicePanel .service-fold-group").forEach(group => {
        const isOpen = group.dataset.group === groupKey;
        group.classList.toggle("is-open", isOpen);
        group.querySelector(".service-fold-group-trigger")?.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
}

function updatePopupServiceFoldSelection() {
    const select = document.getElementById("locationPopupVehicleTypeSelect");
    const label = document.getElementById("locationPopupServiceLabel");
    const selector = document.getElementById("locationPopupServiceFold");
    if (!select || !label || !selector) return;

    const selectedOption = select.options[select.selectedIndex];
    const selectedLabel = select.value && selectedOption ? selectedOption.textContent.trim() : "ProClean service for?";
    label.textContent = selectedLabel;
    selector.classList.toggle("has-selection", Boolean(select.value));

    document.querySelectorAll("#locationPopupServicePanel .service-fold-option").forEach(option => {
        const isSelected = option.dataset.value === select.value;
        option.classList.toggle("is-selected", isSelected);
        option.setAttribute("aria-selected", isSelected ? "true" : "false");
    });

    document.querySelectorAll("#locationPopupServicePanel .service-fold-group[data-direct-value]").forEach(group => {
        group.classList.toggle("is-selected", group.dataset.directValue === select.value);
    });
}

function selectPopupServiceFoldValue(value) {
    const select = document.getElementById("locationPopupVehicleTypeSelect");
    if (!select) return;

    select.value = value;
    select.classList.toggle("vehicle-type-prompt", !select.value);
    updatePopupServiceFoldSelection();
    updateLocationPopupFlowState();
    setPopupServiceFoldOpen(false);

    const errorText = document.getElementById("locationPopupError");
    if (errorText) errorText.style.display = "none";
}

function renderPopupServiceFoldMenu() {
    const select = document.getElementById("locationPopupVehicleTypeSelect");
    const panel = document.getElementById("locationPopupServicePanel");
    if (!select || !panel) return;

    const groups = { car: [], home: [], other: [] };
    Array.from(select.options).forEach(option => {
        if (!option.value) return;
        groups[getPopupServiceGroup(option.textContent || "")].push({
            value: option.value,
            label: (option.textContent || "").trim()
        });
    });

    panel.replaceChildren();
    const groupMeta = {
        car: { title: "Car Care", icon: "fa-car-side" },
        home: { title: "Home Care", icon: "fa-house" }
    };
    const selectedGroup = select.value ? getPopupServiceGroup(select.options[select.selectedIndex]?.textContent || "") : "";
    const firstFoldGroup = selectedGroup !== "other" && groups[selectedGroup]?.length > 1
        ? selectedGroup
        : (!select.value ? (["car", "home"].find(key => groups[key].length > 1) || "") : "");

    ["car", "home"].forEach(groupKey => {
        if (!groups[groupKey].length) return;
        const meta = groupMeta[groupKey];
        const group = document.createElement("section");
        group.className = "service-fold-group";
        group.dataset.group = groupKey;
        const isDirectSelection = groups[groupKey].length === 1;
        if (isDirectSelection) {
            group.dataset.directValue = groups[groupKey][0].value;
            group.classList.add("is-direct");
        }

        const groupTrigger = document.createElement("button");
        groupTrigger.type = "button";
        groupTrigger.className = "service-fold-group-trigger";
        if (!isDirectSelection) groupTrigger.setAttribute("aria-expanded", "false");
        groupTrigger.innerHTML = `
            <span class="service-fold-group-icon" aria-hidden="true"><i class="fas ${meta.icon}"></i></span>
            <span class="service-fold-group-copy">
                <strong>${meta.title}</strong>
            </span>
            ${isDirectSelection
                ? '<span class="service-fold-direct-mark" aria-hidden="true"><i class="fas fa-arrow-right"></i></span>'
                : '<span class="service-fold-chevron" aria-hidden="true"><i class="fas fa-chevron-down"></i></span>'}`;

        const optionsWrap = document.createElement("div");
        optionsWrap.className = "service-fold-options-wrap";
        const options = document.createElement("div");
        options.className = "service-fold-options";
        optionsWrap.appendChild(options);

        groups[groupKey].forEach(item => options.appendChild(createPopupServiceFoldOption(item)));
        group.appendChild(groupTrigger);
        if (!isDirectSelection) group.appendChild(optionsWrap);
        panel.appendChild(group);
    });

    if (groups.other.length) {
        const other = document.createElement("div");
        other.className = "service-fold-other";
        const title = document.createElement("div");
        title.className = "service-fold-other-title";
        title.textContent = "Other Services";
        const options = document.createElement("div");
        options.className = "service-fold-options";
        groups.other.forEach(item => options.appendChild(createPopupServiceFoldOption(item)));
        other.append(title, options);
        panel.appendChild(other);
    }

    setPopupServiceGroupOpen(firstFoldGroup);
    updatePopupServiceFoldSelection();
}

function createPopupServiceFoldOption(item) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "service-fold-option";
    option.dataset.value = item.value;
    option.setAttribute("role", "option");

    const label = document.createElement("span");
    label.textContent = item.label;
    const check = document.createElement("span");
    check.className = "service-fold-option-check";
    check.setAttribute("aria-hidden", "true");
    check.innerHTML = '<i class="fas fa-check"></i>';
    option.append(label, check);
    return option;
}

function initPopupServiceFoldMenu() {
    const selector = document.getElementById("locationPopupServiceFold");
    const trigger = document.getElementById("locationPopupServiceTrigger");
    const panel = document.getElementById("locationPopupServicePanel");
    const select = document.getElementById("locationPopupVehicleTypeSelect");
    if (!selector || !trigger || !panel || !select || selector.dataset.ready === "true") return;

    selector.dataset.ready = "true";
    trigger.addEventListener("click", () => {
        setPopupCityFoldOpen(false);
        setPopupServiceFoldOpen(!selector.classList.contains("is-menu-open"));
    });

    panel.addEventListener("click", event => {
        const groupTrigger = event.target.closest(".service-fold-group-trigger");
        if (groupTrigger) {
            const group = groupTrigger.closest(".service-fold-group");
            if (group.dataset.directValue) {
                selectPopupServiceFoldValue(group.dataset.directValue);
                return;
            }
            const shouldOpen = !group.classList.contains("is-open");
            setPopupServiceGroupOpen(shouldOpen ? group.dataset.group : "");
            return;
        }

        const option = event.target.closest(".service-fold-option");
        if (!option) return;
        selectPopupServiceFoldValue(option.dataset.value);
    });

    document.addEventListener("click", event => {
        if (!selector.contains(event.target)) setPopupServiceFoldOpen(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setPopupServiceFoldOpen(false);
    });

    renderPopupServiceFoldMenu();
}

function syncPageFilterSparkleTarget() {
    const citySelector = document.getElementById("pageCityFold");
    const serviceSelector = document.getElementById("pageServiceFold");
    const cityTrigger = document.getElementById("pageCityTrigger");
    const serviceTrigger = document.getElementById("pageServiceTrigger");
    const cityPanel = document.getElementById("pageCityPanel");
    const servicePanel = document.getElementById("pageServicePanel");
    [cityTrigger, serviceTrigger, cityPanel, servicePanel]
        .forEach(control => control?.classList.remove("is-next-action"));

    let target = null;
    if (citySelector?.classList.contains("is-menu-open")) {
        target = cityPanel;
    } else if (serviceSelector?.classList.contains("is-menu-open")) {
        target = servicePanel;
    }
    target?.classList.add("is-next-action");
}

function syncPageFilterExpandedState() {
    const hasOpenFilter = Boolean(document.querySelector(".city-topbar .page-fold-selector.is-menu-open"));
    document.body.classList.toggle("page-filter-open", hasOpenFilter);
}

function setPageCityFoldOpen(isOpen) {
    const selector = document.getElementById("pageCityFold");
    const trigger = document.getElementById("pageCityTrigger");
    if (!selector || !trigger) return;

    if (isOpen) {
        const serviceSelector = document.getElementById("pageServiceFold");
        const serviceTrigger = document.getElementById("pageServiceTrigger");
        serviceSelector?.classList.remove("is-menu-open", "is-scroll-ready");
        serviceTrigger?.setAttribute("aria-expanded", "false");
    }
    selector.classList.toggle("is-menu-open", isOpen);
    setFoldScrollReadiness(selector, isOpen);
    trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    syncPageFilterSparkleTarget();
    syncPageFilterExpandedState();
}

function setPageServiceFoldOpen(isOpen) {
    const selector = document.getElementById("pageServiceFold");
    const trigger = document.getElementById("pageServiceTrigger");
    if (!selector || !trigger || (isOpen && trigger.disabled)) return;

    if (isOpen) {
        const citySelector = document.getElementById("pageCityFold");
        const cityTrigger = document.getElementById("pageCityTrigger");
        citySelector?.classList.remove("is-menu-open", "is-scroll-ready");
        cityTrigger?.setAttribute("aria-expanded", "false");
    }
    selector.classList.toggle("is-menu-open", isOpen);
    setFoldScrollReadiness(selector, isOpen);
    trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    syncPageFilterSparkleTarget();
    syncPageFilterExpandedState();
}

function updatePageCityFoldSelection() {
    const select = document.getElementById("cityDropdown");
    const label = document.getElementById("pageCityLabel");
    if (!select || !label) return;

    const selectedOption = select.options[select.selectedIndex];
    label.textContent = select.value && selectedOption ? selectedOption.textContent.trim() : "Select city";
    document.querySelectorAll("#pageCityPanel .city-fold-option").forEach(option => {
        const isSelected = option.dataset.value === select.value;
        option.classList.toggle("is-selected", isSelected);
        option.setAttribute("aria-selected", isSelected ? "true" : "false");
    });

    const serviceTrigger = document.getElementById("pageServiceTrigger");
    if (serviceTrigger) serviceTrigger.disabled = !select.value;
    syncPageFilterSparkleTarget();
}

function renderPageCityFoldMenu() {
    const select = document.getElementById("cityDropdown");
    const panel = document.getElementById("pageCityPanel");
    if (!select || !panel) return;

    panel.replaceChildren();
    Array.from(select.options).forEach(nativeOption => {
        if (!nativeOption.value) return;
        const option = createPopupServiceFoldOption({
            value: nativeOption.value,
            label: (nativeOption.textContent || "").trim()
        });
        option.classList.add("city-fold-option");
        panel.appendChild(option);
    });
    updatePageCityFoldSelection();
}

function setPageServiceGroupOpen(groupKey) {
    document.querySelectorAll("#pageServicePanel .service-fold-group").forEach(group => {
        const isOpen = group.dataset.group === groupKey;
        group.classList.toggle("is-open", isOpen);
        group.querySelector(".service-fold-group-trigger")?.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
}

function updatePageServiceFoldSelection() {
    const select = document.getElementById("vehicleTypeDropdown");
    const label = document.getElementById("pageServiceLabel");
    const selector = document.getElementById("pageServiceFold");
    if (!select || !label || !selector) return;

    const selectedOption = select.options[select.selectedIndex];
    label.textContent = select.value && selectedOption ? selectedOption.textContent.trim() : "ProClean service for?";
    selector.classList.toggle("has-selection", Boolean(select.value));
    document.querySelectorAll("#pageServicePanel .service-fold-option").forEach(option => {
        const isSelected = option.dataset.value === select.value;
        option.classList.toggle("is-selected", isSelected);
        option.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
    document.querySelectorAll("#pageServicePanel .service-fold-group[data-direct-value]").forEach(group => {
        group.classList.toggle("is-selected", group.dataset.directValue === select.value);
    });
}

function renderPageServiceFoldMenu() {
    const select = document.getElementById("vehicleTypeDropdown");
    const panel = document.getElementById("pageServicePanel");
    if (!select || !panel) return;

    const groups = { car: [], home: [], other: [] };
    Array.from(select.options).forEach(option => {
        if (!option.value) return;
        groups[getPopupServiceGroup(option.textContent || "")].push({
            value: option.value,
            label: (option.textContent || "").trim()
        });
    });

    panel.replaceChildren();
    const groupMeta = {
        car: { title: "Car Care", icon: "fa-car-side" },
        home: { title: "Home Care", icon: "fa-house" }
    };
    const selectedGroup = select.value ? getPopupServiceGroup(select.options[select.selectedIndex]?.textContent || "") : "";
    const firstFoldGroup = selectedGroup !== "other" && groups[selectedGroup]?.length > 1
        ? selectedGroup
        : (!select.value ? (["car", "home"].find(key => groups[key].length > 1) || "") : "");

    ["car", "home"].forEach(groupKey => {
        if (!groups[groupKey].length) return;
        const meta = groupMeta[groupKey];
        const group = document.createElement("section");
        group.className = "service-fold-group";
        group.dataset.group = groupKey;
        const isDirectSelection = groups[groupKey].length === 1;
        if (isDirectSelection) {
            group.dataset.directValue = groups[groupKey][0].value;
            group.classList.add("is-direct");
        }

        const groupTrigger = document.createElement("button");
        groupTrigger.type = "button";
        groupTrigger.className = "service-fold-group-trigger";
        if (!isDirectSelection) groupTrigger.setAttribute("aria-expanded", "false");
        groupTrigger.innerHTML = `
            <span class="service-fold-group-icon" aria-hidden="true"><i class="fas ${meta.icon}"></i></span>
            <span class="service-fold-group-copy"><strong>${meta.title}</strong></span>
            ${isDirectSelection
                ? '<span class="service-fold-direct-mark" aria-hidden="true"><i class="fas fa-arrow-right"></i></span>'
                : '<span class="service-fold-chevron" aria-hidden="true"><i class="fas fa-chevron-down"></i></span>'}`;

        const optionsWrap = document.createElement("div");
        optionsWrap.className = "service-fold-options-wrap";
        const options = document.createElement("div");
        options.className = "service-fold-options";
        groups[groupKey].forEach(item => options.appendChild(createPopupServiceFoldOption(item)));
        optionsWrap.appendChild(options);
        group.appendChild(groupTrigger);
        if (!isDirectSelection) group.appendChild(optionsWrap);
        panel.appendChild(group);
    });

    if (groups.other.length) {
        const other = document.createElement("div");
        other.className = "service-fold-other";
        other.innerHTML = '<div class="service-fold-other-title">Other Services</div>';
        const options = document.createElement("div");
        options.className = "service-fold-options";
        groups.other.forEach(item => options.appendChild(createPopupServiceFoldOption(item)));
        other.appendChild(options);
        panel.appendChild(other);
    }

    setPageServiceGroupOpen(firstFoldGroup);
    updatePageServiceFoldSelection();
}

function selectPageServiceFoldValue(value) {
    const select = document.getElementById("vehicleTypeDropdown");
    if (!select) return;
    select.value = value;
    updatePageServiceFoldSelection();
    setPageServiceFoldOpen(false);
    select.dispatchEvent(new Event("change", { bubbles: true }));
}

function initPageFoldMenus() {
    const citySelector = document.getElementById("pageCityFold");
    const cityTrigger = document.getElementById("pageCityTrigger");
    const cityPanel = document.getElementById("pageCityPanel");
    const citySelect = document.getElementById("cityDropdown");
    const serviceSelector = document.getElementById("pageServiceFold");
    const serviceTrigger = document.getElementById("pageServiceTrigger");
    const servicePanel = document.getElementById("pageServicePanel");
    if (!citySelector || !cityTrigger || !cityPanel || !citySelect ||
        !serviceSelector || !serviceTrigger || !servicePanel || citySelector.dataset.ready === "true") return;

    citySelector.dataset.ready = "true";
    serviceSelector.dataset.ready = "true";
    cityTrigger.addEventListener("click", () => setPageCityFoldOpen(!citySelector.classList.contains("is-menu-open")));
    serviceTrigger.addEventListener("click", () => setPageServiceFoldOpen(!serviceSelector.classList.contains("is-menu-open")));

    cityPanel.addEventListener("click", event => {
        const option = event.target.closest(".city-fold-option");
        if (!option) return;
        citySelect.value = option.dataset.value;
        updatePageCityFoldSelection();
        setPageCityFoldOpen(false);
        citySelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    servicePanel.addEventListener("click", event => {
        const groupTrigger = event.target.closest(".service-fold-group-trigger");
        if (groupTrigger) {
            const group = groupTrigger.closest(".service-fold-group");
            if (group.dataset.directValue) {
                selectPageServiceFoldValue(group.dataset.directValue);
            } else {
                setPageServiceGroupOpen(group.classList.contains("is-open") ? "" : group.dataset.group);
            }
            return;
        }
        const option = event.target.closest(".service-fold-option");
        if (option) selectPageServiceFoldValue(option.dataset.value);
    });

    document.addEventListener("click", event => {
        if (!citySelector.contains(event.target)) setPageCityFoldOpen(false);
        if (!serviceSelector.contains(event.target)) setPageServiceFoldOpen(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        setPageCityFoldOpen(false);
        setPageServiceFoldOpen(false);
    });

    renderPageCityFoldMenu();
    renderPageServiceFoldMenu();
}

function populateVehicleTypeOptions(vehicleTypes = [], selectedValue = "") {
    availableVehicleTypes = [...vehicleTypes];
    const normalizedSelected = normalizeVehicleType(selectedValue);
    const availableSelections = [...vehicleTypes, HOME_CARE_PREVIEW_VALUE];
    const optionsMarkup = [`<option value="">Select ProClean service</option>`]
        .concat(vehicleTypes.map(type => `<option value="${type}">${formatVehicleTypeLabel(type)}</option>`))
        .concat(`<option value="${HOME_CARE_PREVIEW_VALUE}">Home Care</option>`)
        .join("");

    const dropdown = document.getElementById("vehicleTypeDropdown");
    const popupDropdown = document.getElementById("locationPopupVehicleTypeSelect");

    if (dropdown) {
        dropdown.innerHTML = optionsMarkup;
        dropdown.disabled = false;
        dropdown.style.display = "block";
        dropdown.value = availableSelections.includes(normalizedSelected) ? normalizedSelected : "";
        dropdown.classList.toggle("vehicle-type-prompt", !dropdown.value);
        renderPageServiceFoldMenu();
    }

    if (popupDropdown) {
        popupDropdown.innerHTML = optionsMarkup;
        popupDropdown.disabled = false;
        popupDropdown.style.display = "block";
        popupDropdown.value = availableSelections.includes(normalizedSelected) ? normalizedSelected : "";
        popupDropdown.classList.toggle("vehicle-type-prompt", !popupDropdown.value);
        renderPopupServiceFoldMenu();
        updateLocationPopupFlowState();
    }
}

function syncVehicleTypeSelection(vehicleType, { persist = true } = {}) {
    currentVehicleType = normalizeVehicleType(vehicleType);

    const dropdown = document.getElementById("vehicleTypeDropdown");
    const popupDropdown = document.getElementById("locationPopupVehicleTypeSelect");

    if (dropdown) {
        dropdown.value = currentVehicleType;
        dropdown.classList.toggle("vehicle-type-prompt", !currentVehicleType && dropdown.style.display !== "none");
        updatePageServiceFoldSelection();
    }

    if (popupDropdown) {
        popupDropdown.value = currentVehicleType;
        popupDropdown.classList.toggle("vehicle-type-prompt", !currentVehicleType && popupDropdown.style.display !== "none");
        updatePopupServiceFoldSelection();
        updateLocationPopupFlowState();
    }

    if (persist) {
        saveVehicleType(currentVehicleType);
    }
}

function filterServicesByVehicleType(services = [], vehicleType = currentVehicleType) {
    const normalizedVehicleType = normalizeVehicleType(vehicleType);
    if (!normalizedVehicleType) {
        return [];
    }

    return services.filter(service => {
        const tag = extractVehicleTypeTag(service.long_details);
        return !tag || tag === normalizedVehicleType;
    });
}

function extractServiceRequirements(longDetails = "") {
    const lines = String(longDetails || "")
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    for (const line of lines) {
        if (!line.startsWith("!")) continue;

        return line
            .slice(1)
            .split(",")
            .map(item => item.trim())
            .filter(Boolean);
    }

    return [];
}

function showServiceRequirementsPopup(serviceName, requirements = []) {
    if (!requirements.length) {
        return Promise.resolve(true);
    }

    const existingPopup = document.getElementById("serviceRequirementsPopup");
    if (existingPopup) {
        existingPopup.remove();
    }

    const savedConsents = new Set(
        [...(window.KwikkwashAuth?.getUser?.()?.service_requirement_consents || []), ...pendingRequirementConsents]
            .map(item => String(item || "").replace(/\s+/g, " ").trim().toLowerCase())
            .filter(Boolean)
    );

    return new Promise((resolve) => {
        const popup = document.createElement("div");
        popup.id = "serviceRequirementsPopup";
        popup.className = "confirm-popup show";

        popup.innerHTML = `
            <div class="confirm-box requirement-confirm-box">
                <div class="confirm-header">
                    <h3><i class="fas fa-circle-exclamation"></i> Confirm Availability</h3>
                </div>
                <div class="confirm-body requirement-confirm-body">
                    <p class="requirement-confirm-text">Please confirm availability before booking <strong>${escapeBookingMarkup(serviceName)}</strong>.</p>
                    <div class="requirement-checklist">
                        ${requirements.map((requirement, index) => `
                            <label class="requirement-item" for="requirementCheck${index}">
                                <input type="checkbox" id="requirementCheck${index}" data-requirement="${requirement}" ${savedConsents.has(String(requirement).replace(/\s+/g, " ").trim().toLowerCase()) ? "checked" : ""}>
                                <span>${requirement}</span>
                            </label>
                        `).join("")}
                    </div>
                </div>
                <div class="confirm-buttons">
                    <button id="serviceRequirementCancelBtn" class="confirm-btn cancel" type="button">
                        <i class="fas fa-xmark"></i> Cancel
                    </button>
                    <button id="serviceRequirementConfirmBtn" class="confirm-btn confirm" type="button" disabled>
                        <i class="fas fa-check"></i> OK
                    </button>
                </div>
            </div>
        `;

        const cleanup = (result) => {
            popup.remove();
            resolve(result);
        };

        const confirmBtn = popup.querySelector("#serviceRequirementConfirmBtn");
        const cancelBtn = popup.querySelector("#serviceRequirementCancelBtn");
        const checkboxes = Array.from(popup.querySelectorAll('.requirement-item input[type="checkbox"]'));

        const updateConfirmState = () => {
            const allChecked = checkboxes.every(input => input.checked);
            confirmBtn.disabled = !allChecked;
        };

        checkboxes.forEach(input => input.addEventListener("change", updateConfirmState));
        cancelBtn.addEventListener("click", () => cleanup(false));
        confirmBtn.addEventListener("click", async () => {
            if (!confirmBtn.disabled) {
                const confirmedRequirements = checkboxes.map(input => input.dataset.requirement).filter(Boolean);
                confirmedRequirements.forEach(requirement => pendingRequirementConsents.add(requirement));
                if (window.KwikkwashAuth?.getUser?.() && window.KwikkwashAuth?.saveRequirementConsents) {
                    confirmBtn.disabled = true;
                    await flushPendingRequirementConsents();
                }
                cleanup(true);
            }
        });
        popup.addEventListener("click", (event) => {
            if (event.target === popup) {
                cleanup(false);
            }
        });

        document.body.appendChild(popup);
        updateConfirmState();
    });
}

async function resolveVehicleTypesForCity(city, preferredVehicleType = "") {
    if (!city || city === "Other") {
        populateVehicleTypeOptions([], "");
        syncVehicleTypeSelection("", { persist: false });
        return [];
    }

    const services = await fetchServices(city);
    const vehicleTypes = getVehicleTypesFromServices(services);
    const nextVehicleType = normalizeVehicleType(preferredVehicleType || currentVehicleType || getSavedVehicleType());
    const resolvedVehicleType = resolveProCleanSelection(vehicleTypes, nextVehicleType);

    populateVehicleTypeOptions(vehicleTypes, resolvedVehicleType);
    syncVehicleTypeSelection(resolvedVehicleType, { persist: false });

    return vehicleTypes;
}

function showCityEntryPrompt(message = "Enter your city to see available services") {
    const container = document.getElementById("servicesList");
    if (!container) return;

    container.innerHTML = `
        <div class="empty-state">
            <i class="fas fa-city"></i>
            <p>${escapeBookingMarkup(message)}</p>
        </div>
    `;
}

function showVehicleTypePrompt(message = "Select a ProClean service to continue") {
    const container = document.getElementById("servicesList");
    if (!container) return;

    container.innerHTML = `
        <div class="empty-state">
            <i class="fas fa-sparkles"></i>
            <p>${message}</p>
        </div>
    `;
}

function showPremiumServicesLoader(message = "Curating services for you") {
    const container = document.getElementById("servicesList");
    if (!container) return;

    container.innerHTML = `
        <div class="premium-services-loader" role="status" aria-live="polite">
            <div class="premium-loader-heading">
                <span class="premium-loader-mark"><i class="fas fa-sparkles" aria-hidden="true"></i></span>
                <div>
                    <strong>${message}</strong>
                    <small>Matching the best ProClean options</small>
                </div>
            </div>
            <div class="premium-skeleton-grid" aria-hidden="true">
                ${Array.from({ length: 3 }, (_, index) => `
                    <div class="premium-skeleton-card" style="--skeleton-delay:${index * 110}ms">
                        <span class="premium-skeleton-icon"></span>
                        <span class="premium-skeleton-line line-wide"></span>
                        <span class="premium-skeleton-line line-short"></span>
                    </div>
                `).join("")}
            </div>
        </div>
    `;
}

let serviceSparkleRepeatTimer = null;
let serviceSparkleCleanupTimer = null;
let hasRunInitialServiceSparkle = false;
let serviceSparkleGeneration = 0;

const SERVICE_SPARKLE_STAGGER_MS = 85;
const SERVICE_SPARKLE_ROUND_MS = 2150;
const SERVICE_SPARKLE_TRAIL_DELAY_MS = 335;
const SERVICE_SPARKLE_INITIAL_START_MS = 1100;
const SERVICE_SPARKLE_REFLECTION_DELAY_MS = 4750;
const SERVICE_SPARKLE_REFLECTION_DURATION_MS = 900;
const SERVICE_SPARKLE_REPEAT_GAP_MS = 3000;
const SERVICE_SPARKLE_CLEANUP_BUFFER_MS = 120;

function stopServiceSparkleRepeater() {
    serviceSparkleGeneration += 1;

    if (serviceSparkleRepeatTimer) {
        clearTimeout(serviceSparkleRepeatTimer);
        serviceSparkleRepeatTimer = null;
    }

    if (serviceSparkleCleanupTimer) {
        clearTimeout(serviceSparkleCleanupTimer);
        serviceSparkleCleanupTimer = null;
    }

    document.querySelectorAll(
        ".service-card-sparkle-rollout, .service-card-sparkle-initial, .service-card-sparkle-repeat"
    ).forEach(card => {
        card.classList.remove(
            "service-card-sparkle-rollout",
            "service-card-sparkle-initial",
            "service-card-sparkle-repeat"
        );
    });
}

function serviceSparkleCardsMatch(container, cards) {
    const currentCards = Array.from(container.querySelectorAll(".service-card"));
    return currentCards.length === cards.length && currentCards.every((card, index) => card === cards[index]);
}

function runServiceSparkleCycle(
    container,
    { initial = false, generation = serviceSparkleGeneration } = {}
) {
    const cards = Array.from(container.querySelectorAll(".service-card"));
    if (!cards.length) return null;

    cards.forEach((card, index) => {
        if (!card.style.getPropertyValue("--reveal-delay")) {
            card.style.setProperty("--reveal-delay", `${index * SERVICE_SPARKLE_STAGGER_MS}ms`);
        }
        card.classList.remove(
            "service-card-sparkle-rollout",
            "service-card-sparkle-initial",
            "service-card-sparkle-repeat"
        );
    });

    void container.offsetWidth;
    cards.forEach(card => {
        card.classList.add("service-card-sparkle-rollout");
        card.classList.add(initial ? "service-card-sparkle-initial" : "service-card-sparkle-repeat");
    });

    if (serviceSparkleCleanupTimer) {
        clearTimeout(serviceSparkleCleanupTimer);
    }

    const lastStagger = Math.max(0, cards.length - 1) * SERVICE_SPARKLE_STAGGER_MS;
    const visualDuration = lastStagger + (initial
        ? SERVICE_SPARKLE_INITIAL_START_MS
            + SERVICE_SPARKLE_REFLECTION_DELAY_MS
            + SERVICE_SPARKLE_REFLECTION_DURATION_MS
        : SERVICE_SPARKLE_ROUND_MS + SERVICE_SPARKLE_TRAIL_DELAY_MS);

    serviceSparkleCleanupTimer = setTimeout(() => {
        if (generation === serviceSparkleGeneration && serviceSparkleCardsMatch(container, cards)) {
            cards.forEach(card => {
                card.classList.remove(
                    "service-card-sparkle-rollout",
                    "service-card-sparkle-initial",
                    "service-card-sparkle-repeat"
                );
            });
        }
        serviceSparkleCleanupTimer = null;
    }, visualDuration + SERVICE_SPARKLE_CLEANUP_BUFFER_MS);

    return { cards, generation, visualDuration };
}

/* ===== KWIKKWASH ADAPTIVE PERFORMANCE ENGINE ===== */
function getKwikkwashPerformanceTier() {
    const memory = Number(navigator.deviceMemory) || 0;
    const cores = Number(navigator.hardwareConcurrency) || 0;
    if ((memory > 0 && memory <= 2) || (cores > 0 && cores <= 2)) return "performance";
    if ((memory > 0 && memory <= 4) || (cores > 0 && cores <= 4)) return "balanced";
    return "premium";
}
function getKwikkwashSparkleGap() {
    const tier = getKwikkwashPerformanceTier();
    if (tier === "performance") return 10000;
    if (tier === "balanced") return 6000;
    return SERVICE_SPARKLE_REPEAT_GAP_MS;
}
document.documentElement.dataset.kwaPerformance = getKwikkwashPerformanceTier();

function scheduleServiceSparkleRepeat(container, cycle) {
    serviceSparkleRepeatTimer = setTimeout(() => {
        serviceSparkleRepeatTimer = null;

        if (
            cycle.generation !== serviceSparkleGeneration
            || !container.isConnected
            || !serviceSparkleCardsMatch(container, cycle.cards)
        ) {
            return;
        }

        const bounds = container.getBoundingClientRect();
        if (document.hidden || document.documentElement.classList.contains("kwa-scroll-active") || bounds.bottom <= 0 || bounds.top >= window.innerHeight || bounds.height === 0) {
            scheduleServiceSparkleRepeat(container, cycle);
            return;
        }
        const nextCycle = runServiceSparkleCycle(container, { generation: cycle.generation });
        if (!nextCycle) return;

        scheduleServiceSparkleRepeat(container, nextCycle);
    }, cycle.visualDuration + getKwikkwashSparkleGap());
}

function revealRenderedServiceCards() {
    const container = document.getElementById("servicesList");
    if (!container) return;

    stopServiceSparkleRepeater();
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    container.querySelectorAll(".service-card").forEach((card, index) => {
        const revealDelay = index * SERVICE_SPARKLE_STAGGER_MS;
        card.style.setProperty("--reveal-delay", `${revealDelay}ms`);
        card.classList.add("service-card-premium-reveal");

        setTimeout(() => {
            card.classList.remove("service-card-premium-reveal");
        }, 1100 + revealDelay);
    });

    const isInitialCycle = !hasRunInitialServiceSparkle;
    const cycle = runServiceSparkleCycle(container, {
        initial: isInitialCycle,
        generation: serviceSparkleGeneration
    });
    if (!cycle) return;

    if (isInitialCycle) hasRunInitialServiceSparkle = true;
    scheduleServiceSparkleRepeat(container, cycle);
}

function getCleaningSparkleRolloutMarkup() {
    return `
        <span class="cleaning-sparkle-rollout" aria-hidden="true">
            <span class="kwa-orbit-border"></span>
            <span class="orbit-clean-star star-main"></span>
            <span class="orbit-clean-star star-trail-one"></span>
            <span class="orbit-clean-star star-trail-two"></span>
            <span class="corner-clean-spark spark-top-right"></span>
            <span class="corner-clean-spark spark-bottom-right"></span>
            <span class="corner-clean-spark spark-bottom-left"></span>
            <span class="corner-clean-spark spark-top-left"></span>
        </span>
    `;
}

function renderServicesWithPremiumTransition(services = []) {
    stopServiceSparkleRepeater();

    if (serviceMenuTransitionTimer) {
        clearTimeout(serviceMenuTransitionTimer);
    }

    clearTransientBookingUi();
    showPremiumServicesLoader(
        currentVehicleType === HOME_CARE_PREVIEW_VALUE
            ? "Opening the Home Care collection"
            : "Curating services for your vehicle"
    );

    serviceMenuTransitionTimer = setTimeout(() => {
        serviceMenuTransitionTimer = null;
        renderServices(services);
        revealRenderedServiceCards();
    }, 220);
}

function clearTransientBookingUi() {
    document.getElementById("slotsContainer").innerHTML = "";
    const slotsSection = document.getElementById("slotsSection");
    if (slotsSection) slotsSection.style.display = "none";

    document.getElementById("userFormContainer").style.display = "none";
    window.__slotData = null;
    window.__selectedSlot = null;
}

function revealAppAfterLocationReady() {
    const loader = document.getElementById("appLoader");
    document.body.classList.remove("app-loading");
    document.body.classList.add("app-ready");

    setTimeout(() => {
        document.body.classList.add("city-selection-compact");
    }, 900);

    if (loader) {
        loader.classList.add("hide");
        setTimeout(() => loader.remove(), 450);
    }
}

function moveCitySelectorToTopBar() {
    const topBar = document.getElementById("cityTopBar");
    const citySection = document.querySelector(".services-panel .city-section");
    const accountSlot = document.getElementById("kwaProductAccountSlot");
    if (!topBar || !citySection) return;

    let layout = topBar.querySelector(".city-topbar-layout");
    if (!layout) {
        layout = document.createElement("div");
        layout.className = "city-topbar-layout";
        topBar.appendChild(layout);
    }
    if (accountSlot) layout.appendChild(accountSlot);
    layout.appendChild(citySection);
    document.body.classList.add("city-topbar-mounted");

    const syncTopBarSpace = () => {
        const occupiedHeight = Math.ceil(topBar.getBoundingClientRect().bottom);
        document.documentElement.style.setProperty("--city-topbar-height", `${occupiedHeight}px`);
    };

    window.__cityTopBarResizeObserver?.disconnect();
    if (typeof ResizeObserver === "function") {
        window.__cityTopBarResizeObserver = new ResizeObserver(syncTopBarSpace);
        window.__cityTopBarResizeObserver.observe(layout);
    }
    window.addEventListener("resize", syncTopBarSpace, { passive: true });
    requestAnimationFrame(syncTopBarSpace);
}

async function applyFallbackToOther(prefill = "") {
    setDropdownToCity("Other");
    setOtherCityMode(true, prefill);
    currentCity = DEFAULT_CITY;
    clearTransientBookingUi();
    await loadServicesFromDefault();
}

function prepareOtherCitySelection(prefill = "", message = "Enter your city to see available services") {
    setDropdownToCity("Other");
    setOtherCityMode(true, prefill);
    clearTransientBookingUi();
    currentCity = null;
    showCityEntryPrompt(message);
}

async function applyOtherCityResolution(cityName, { loadDefaultOnNoMatch = true } = {}) {
    const trimmedCity = (cityName || "").trim();
    const matchedCity = fuzzyMatchCity(trimmedCity, availableCities);

    if (matchedCity) {
        setDropdownToCity(matchedCity);
        setOtherCityMode(false);
        currentCity = matchedCity;
        saveConfirmedCity(matchedCity);
        await loadServicesForCity(matchedCity);
        return { matched: true, city: matchedCity };
    }

    setDropdownToCity("Other");
    setOtherCityMode(true, trimmedCity);
    saveConfirmedCity("");

    if (loadDefaultOnNoMatch && trimmedCity) {
        currentCity = DEFAULT_CITY;
        await loadServicesFromDefault();
        return { matched: false, city: trimmedCity, usedDefault: true };
    }

    currentCity = null;
    clearTransientBookingUi();
    showCityEntryPrompt();
    return { matched: false, city: trimmedCity, usedDefault: false };
}

function findNearestPartnerInRange(coords, partners = allPartners) {
    let nearestPartner = null;
    let shortestDistance = Infinity;

    for (const partner of partners) {
        if (!isWithinRange(coords.lat, coords.lng, partner)) continue;

        const distance = getDistanceKm(coords.lat, coords.lng, Number(partner.office_lat), Number(partner.office_lng));
        if (distance < shortestDistance) {
            shortestDistance = distance;
            nearestPartner = partner;
        }
    }

    return nearestPartner;
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) *
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function getCityPartners(city) {
    if (!city || city === "Other") return [];
    return getPartnersForCity(city);
}

function extractCityFromAddressComponents(addressComponents = []) {
    const priorityTypes = [
        "locality",
        "postal_town",
        "administrative_area_level_2",
        "administrative_area_level_1"
    ];

    for (const type of priorityTypes) {
        const component = addressComponents.find(item => item.types?.includes(type));
        if (component) {
            return component.long_name;
        }
    }

    return "";
}

async function waitForGoogleMapsReady(timeoutMs = 4000) {
    if (typeof window.kwikkwashLoadGoogleMaps === "function") {
        const ready = await window.kwikkwashLoadGoogleMaps();
        if (ready) {
            googleMapsReady = true;
            window.googleMapsReady = true;
        }
        return ready;
    }
    if (googleMapsReady && window.google?.maps) return true;

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (googleMapsReady && window.google?.maps) {
            return true;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }

    return false;
}

async function getBrowserLocationPermissionState() {
    if (!navigator.permissions?.query) return "prompt";

    try {
        const result = await navigator.permissions.query({ name: "geolocation" });
        return result.state || "prompt";
    } catch (error) {
        return "prompt";
    }
}

async function showLocationPermissionPopup() {
    const popup = document.getElementById("locationPopup");
    const citySelect = document.getElementById("locationPopupCitySelect");
    const vehicleTypeSelect = document.getElementById("locationPopupVehicleTypeSelect");
    const otherCityInput = document.getElementById("locationPopupOtherCity");
    const confirmBtn = document.getElementById("confirmCitySelectionBtn");
    const errorText = document.getElementById("locationPopupError");
    const savedCity = getSavedConfirmedCity();
    const savedVehicleType = getSavedVehicleType();

    if (savedCity && savedVehicleType) {
        await resolveVehicleTypesForCity(savedCity, savedVehicleType);
        return Promise.resolve({ type: "city", city: savedCity, vehicleType: currentVehicleType });
    }

    return new Promise((resolve) => {
        const cleanup = () => {
            popup.classList.remove("show");
            confirmBtn.onclick = null;
        };

        if (citySelect) {
            citySelect.value = savedCity || "";
            updatePopupCityFoldSelection();
            updateLocationPopupFlowState();
            citySelect.onchange = () => {
                updatePopupCityFoldSelection();
                syncVehicleTypeSelection("", { persist: false });
                updateLocationPopupFlowState();
                const isOther = citySelect.value === "Other";
                if (otherCityInput) {
                    otherCityInput.style.display = isOther ? "block" : "none";
                    if (!isOther) {
                        otherCityInput.value = "";
                    }
                }

                if (errorText) {
                    errorText.style.display = "none";
                }

                if (isOther) {
                    resolveVehicleTypesForCity(DEFAULT_CITY, "").catch(error => {
                        console.error("Error resolving default vehicle types:", error);
                        populateVehicleTypeOptions([], "");
                        syncVehicleTypeSelection("", { persist: false });
                    });
                    return;
                }

                if (!citySelect.value) {
                    populateVehicleTypeOptions([], "");
                    syncVehicleTypeSelection("", { persist: false });
                    return;
                }

                resolveVehicleTypesForCity(citySelect.value, "").catch(error => {
                    console.error("Error resolving vehicle types:", error);
                    populateVehicleTypeOptions([], "");
                    syncVehicleTypeSelection("", { persist: false });
                });
            };
        }

        populateVehicleTypeOptions([], "");
        syncVehicleTypeSelection("", { persist: false });

        if (savedCity && citySelect && citySelect.value && citySelect.value !== "Other") {
            resolveVehicleTypesForCity(citySelect.value, savedVehicleType).catch(error => {
                console.error("Error resolving vehicle types:", error);
                populateVehicleTypeOptions([], "");
                syncVehicleTypeSelection("", { persist: false });
            });
        }

        confirmBtn.onclick = () => {
            const selectedCity = citySelect?.value || "";
            const selectedVehicleType = normalizeVehicleType(vehicleTypeSelect?.value || "");
            if (!selectedCity) {
                if (errorText) {
                    errorText.textContent = "Please select a city to continue.";
                    errorText.style.display = "block";
                }
                return;
            }

            if (selectedCity === "Other") {
                const typedCity = otherCityInput?.value.trim() || "";
                if (!typedCity) {
                    if (errorText) {
                        errorText.textContent = "Please enter your city name to continue.";
                        errorText.style.display = "block";
                    }
                    return;
                }

                if (!selectedVehicleType) {
                    if (errorText) {
                        errorText.textContent = "Please select a ProClean service to continue.";
                        errorText.style.display = "block";
                    }
                    return;
                }

                if (errorText) errorText.style.display = "none";
                saveConfirmedCity("");
                saveVehicleType(selectedVehicleType);
                cleanup();
                resolve({ type: "other", city: typedCity, vehicleType: selectedVehicleType });
                return;
            }

            if (!selectedVehicleType) {
                if (errorText) {
                    errorText.textContent = "Please select a ProClean service to continue.";
                    errorText.style.display = "block";
                }
                return;
            }

            saveConfirmedCity(selectedCity);
            saveVehicleType(selectedVehicleType);
            cleanup();
            resolve({ type: "city", city: selectedCity, vehicleType: selectedVehicleType });
        };

        popup.classList.add("show");
    });
}

async function resolveInitialLocationFlow() {
    if (currentCity) {
        return;
    }

    const citySelection = await showLocationPermissionPopup();
    if (!citySelection) return;

    if (citySelection.type === "other") {
        syncVehicleTypeSelection(citySelection.vehicleType || "");
        prepareOtherCitySelection(citySelection.city);
        await applyOtherCityResolution(citySelection.city, { loadDefaultOnNoMatch: true });
        return;
    }

    const selectedCity = citySelection.city;
    syncVehicleTypeSelection(citySelection.vehicleType || "");
    setDropdownToCity(selectedCity);
    setOtherCityMode(false);
    currentCity = selectedCity;
    await loadServicesForCity(selectedCity);
}

function detectCity(location) {
    if (!location) return null;
    const partner = findNearestPartnerInRange(location);
    return partner?.city || null;
}

function showServicesRetry(retry) {
    window.__currentCityServices = []; clearSelectedServices(); clearTransientBookingUi(); checkoutQuote = null;
    const nextBtn = document.getElementById("nextBtn"); if (nextBtn) nextBtn.style.display = "none";
    const container = document.getElementById("servicesList"); if (!container) return;
    container.innerHTML = `<div class="error-message"><i class="fas fa-exclamation-circle"></i><p>Unable to load services</p><p class="hint">${navigator.onLine === false ? "You are offline. Please reconnect." : "Please check your connection and try again."}</p><button type="button" class="retry-btn"><i class="fas fa-sync-alt"></i> Retry</button></div>`;
    container.querySelector(".retry-btn").addEventListener("click", event => { event.currentTarget.disabled = true; retry(); });
}
async function loadServicesFromDefault() {
    try {
        currentCity = DEFAULT_CITY;
        console.log("Loading default services for:", currentCity);
        const loaderStartedAt = performance.now();
        showPremiumServicesLoader("Preparing services in your city");
        
        const activeServices = await fetchServices(DEFAULT_CITY);
        const remainingLoaderTime = Math.max(0, 180 - (performance.now() - loaderStartedAt));
        if (remainingLoaderTime) {
            await new Promise(resolve => setTimeout(resolve, remainingLoaderTime));
        }
        const vehicleTypes = getVehicleTypesFromServices(activeServices);
        const preferredVehicleType = normalizeVehicleType(currentVehicleType || getSavedVehicleType());
        const resolvedVehicleType = resolveProCleanSelection(vehicleTypes, preferredVehicleType);
        console.log("Default services received:", activeServices.length);
        window.__currentCityServices = activeServices;
        populateVehicleTypeOptions(vehicleTypes, resolvedVehicleType);
        syncVehicleTypeSelection(resolvedVehicleType);
        if (resolvedVehicleType) {
            renderServices(activeServices);
            revealRenderedServiceCards();
        } else {
            showVehicleTypePrompt();
        }
        
        const slotsSection = document.getElementById("slotsSection");
        if (slotsSection) slotsSection.style.display = 'none';
        
        document.getElementById("slotsContainer").innerHTML = '';
        window.__slotData = null;
    } catch (error) {
        console.error("Error loading default services:", error); if (currentCity === DEFAULT_CITY) showServicesRetry(() => loadServicesFromDefault());
    }
}

/* ===== KWIKKWASH API REQUEST DEDUPLICATION ===== */
const kwaPendingServiceRequests = new Map();

function fetchServices(city) {
    if (!city) return Promise.resolve([]);
    const key = String(city);
    if (kwaPendingServiceRequests.has(key)) {
        return kwaPendingServiceRequests.get(key);
    }
    const request = fetchServicesInternal(city).finally(() => {
        kwaPendingServiceRequests.delete(key);
    });
    kwaPendingServiceRequests.set(key, request);
    return request;
}

async function fetchServicesInternal(city) {
    if (!city) return [];
    try {
        const allowDefaultFallback = city === "Other" || String(city).startsWith("Other,");
        const requestedCity = city === "Other"
            ? (currentCity || "Rampur")
            : (city.startsWith("Other,") ? city.split(",")[1] : city);
        const actualCity = resolveKnownCityName(requestedCity) || requestedCity;
        console.log("Fetching services for:", actualCity, "currentCity:", currentCity);
            
        const resPartners = await fetchPublicApi(`${BASE_URL}/kwikkwash/partners/city/${encodeURIComponent(actualCity)}`);
        let partners = resPartners.ok && Array.isArray(resPartners.data) ? resPartners.data : null; if (allowDefaultFallback && (!partners || !partners.length)) partners = getPartnersForCity(actualCity); if (!Array.isArray(partners) || (!partners.length && !resPartners.ok)) throw new Error("Partners temporarily unavailable"); if (!Array.isArray(partners) || partners.length === 0) {
            if (allowDefaultFallback && actualCity !== DEFAULT_CITY) {
                console.warn("No partners found, retrying with default city");
                return fetchServices(DEFAULT_CITY);
            }
            return [];
        }

        let servicesMap = {};

        const partnerResults = [];
        const PARTNER_BATCH_SIZE = 4;
        for (let offset = 0; offset < partners.length; offset += PARTNER_BATCH_SIZE) {
            const batch = await Promise.all(partners.slice(offset, offset + PARTNER_BATCH_SIZE).map(async p => {
                const res = await fetchPublicApi(`${BASE_URL}/kwikkwash/partner-services?partner_code=${encodeURIComponent(p.partner_code)}`);
                if (!res.ok || !Array.isArray(res.data)) throw new Error("Services temporarily unavailable"); return { p, services: res.data };
            }));
            partnerResults.push(...batch);
        }
        for (const { p, services } of partnerResults) {
            for (let s of services) {
                if (s.active === 1) {
                    // KW03_STABLE_SERVICE_SELECTION
                    if (!Number.isSafeInteger(Number(s.id)) || Number(s.id)<=0) throw new Error("Incomplete service catalog");
                    servicesMap[s.id] = {
                        service_code: s.service_code,
                        display_name: s.display_name || "",
                        price: s.price,
                        units: s.units,
                        short_details: s.short_details,
                        long_details: s.long_details,
                        partner_code: p.partner_code
                    };
                }
            }
        }

        const services = Object.entries(servicesMap).map(([id, data]) => ({
            id: Number(id),
            service_code: data.service_code,
            display_name: data.display_name,
            price: data.price,
            units: data.units,
            short_details: data.short_details,
            long_details: data.long_details,
            partner_code: data.partner_code
        }));

        if (services.length === 0) {
            if (allowDefaultFallback && actualCity !== DEFAULT_CITY) {
                console.warn("No services found, retrying with default city");
                return fetchServices(DEFAULT_CITY);
            }
            return [];
        }

        return services;
    } catch (error) { const isOther = city === "Other" || String(city).startsWith("Other,"); const requestedCity = city === "Other" ? (currentCity || DEFAULT_CITY) : (isOther ? city.split(",")[1] : city); const actualCity = resolveKnownCityName(requestedCity) || requestedCity; if (isOther && actualCity !== DEFAULT_CITY) return fetchServices(DEFAULT_CITY); console.warn("Services temporarily unavailable"); throw error; }
}

// KW02B_CUSTOMER_DISPLAY_NAME
function kwaServiceDisplayName(service) {
    return String(service.display_name || "").trim() || String(service.service_code || "").replace(/_/g, " ");
}

function renderServices(services) {
    const container = document.getElementById("servicesList");
    container.innerHTML = "";
    selectedServices = [];
    updateTotal();
    updateServiceCount();

    if (currentVehicleType === HOME_CARE_PREVIEW_VALUE) {
        renderHomeCarePreview();
        return;
    }

    const filteredServices = filterServicesByVehicleType(services);
    const sortedServices = [...filteredServices].sort((a, b) => {
        const priceDiff = (Number(a.price) || 0) - (Number(b.price) || 0);
        if (priceDiff !== 0) return priceDiff;
        return String(a.service_code || "").localeCompare(String(b.service_code || ""));
    });

    if (sortedServices.length === 0) {
        const isVehicleFiltered = Boolean(normalizeVehicleType(currentVehicleType));
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-tools"></i>
                <p>${isVehicleFiltered ? "No services available for this vehicle type in this city" : "No services available in this city"}</p>
                <p class="hint">${isVehicleFiltered ? "Try selecting another vehicle type or city" : "Try selecting another city"}</p>
            </div>
        `;
        return;
    }

    sortedServices.forEach(service => {
        const div = document.createElement("article");
        div.className = `service-card`;
        div.setAttribute('data-code', service.service_code);
        div.setAttribute('data-service-id', String(service.id));
        div.setAttribute('data-requirements', JSON.stringify(extractServiceRequirements(service.long_details)));
        
        const timeInHours = service.units ? (service.units * 10 / 60).toFixed(1) : 0;

        // Escape long_details for data attribute
        const escapedLongDetails = escapeBookingMarkup(String(service.long_details || "").replace(/\r?\n/g, "<br>"));

        div.innerHTML = `
            <div class="service-card-inner">
                <div class="service-card-front">
                    <div class="service-header">
                        <div class="service-icon">${getServiceIconMarkup(service.service_code)}</div>
                        <div class="service-checkbox"></div>
                    </div>
                    
                    <div>
                        <h3 class="service-name">${escapeBookingMarkup(kwaServiceDisplayName(service))}</h3>
                        <div class="service-price">&#8377;${escapeBookingMarkup(service.price)}</div>
                        
                        ${service.units ? `
                            <div class="service-duration">
                                <i class="far fa-clock"></i>
                                ${timeInHours} hrs approx
                            </div>
                        ` : ''}
                    </div>
                    
                    <input type="checkbox" 
                        class="service-checkbox-input" 
                        data-code="${escapeBookingMarkup(service.service_code)}"
                        data-service-id="${escapeBookingMarkup(service.id)}"
                        data-service-name="${escapeBookingMarkup(kwaServiceDisplayName(service))}" 
                        data-price="${escapeBookingMarkup(service.price)}"
                        data-units="${escapeBookingMarkup(service.units || '')}"
                        data-partner-code="${escapeBookingMarkup(service.partner_code || '')}"
                        style="display: none;">
                </div>
                
                <div class="service-card-back">
                    <div class="service-back-content">
                        <div class="service-back-title">${escapeBookingMarkup(kwaServiceDisplayName(service))}</div>
                        <div class="service-back-text">
                            ${safeServiceDetailsMarkup(service.short_details || "Premium quality service")}
                        </div>
                    </div>
                </div>
            </div>

            ${getCleaningSparkleRolloutMarkup()}
            
            ${service.long_details ? `
                <button class="info-btn" 
                 data-title="${escapeBookingMarkup(kwaServiceDisplayName(service))}"
                 data-content="${escapedLongDetails}">
                    <i class="fa-solid fa-circle-info"></i>
                 </button>
            ` : ''}
        `;

        container.appendChild(div);
    });

    // Card click selects the service; info button remains independent.
    document.querySelectorAll('.service-card').forEach(card => {
        const checkbox = card.querySelector('.service-checkbox-input');
        const checkDiv = card.querySelector('.service-checkbox');

        if (checkDiv) {
            checkDiv.onclick = (e) => {
                e.stopPropagation();
                if (checkbox) selectSingleService(card, checkbox);
            };
        }

        card.addEventListener('click', function(e) {
            if (e.target.closest('.info-btn') || e.target.closest('.service-checkbox')) return;
            if (checkbox) selectSingleService(this, checkbox);
        });
    });

    document.querySelectorAll(".service-checkbox-input").forEach(cb => {
        cb.addEventListener("change", handleServiceSelection);
    });

    updateServiceCount();
}

function renderHomeCarePreview() { const container = document.getElementById("servicesList"); container.innerHTML = `<article style="grid-column:1/-1;width:100%;box-sizing:border-box;padding:2rem 1.2rem;text-align:center;border:1px solid rgba(212,175,55,.4);border-radius:20px;background:var(--bg-card,#171717);color:var(--text-primary,#fff)"><div style="font-size:3.5rem;color:#e8b944;margin:.3rem 0 1rem"><i class="fas fa-house" aria-hidden="true"></i> <i class="fas fa-sparkles" style="font-size:1.2rem" aria-hidden="true"></i></div><div style="font-size:.75rem;letter-spacing:.15em;font-weight:700;color:#e8b944">KWIKKWASH HOME CARE</div><h2 style="font-size:clamp(1.5rem,5vw,2rem);color:#e8b944;margin:.8rem 0">Something Fresh Is Coming!</h2><p style="line-height:1.7;margin:.8rem auto;max-width:440px">We&apos;re working hard to bring our premium Home Care services right to your doorstep.</p><p style="color:#e8b944;font-weight:600;margin:1.1rem 0">A cleaner home. A happier you.</p><button type="button" id="kwaHomeCareNotify" style="width:min(100%,300px);min-height:48px;border:0;border-radius:12px;background:#e8b944;color:#171717;font-weight:700;font-size:1rem;cursor:pointer"><i class="fas fa-bell" aria-hidden="true"></i> Notify Me</button><p id="kwaHomeCareNotifyStatus" aria-live="polite" style="font-size:.8rem;line-height:1.5;opacity:.8;margin:.8rem 0 0">Be the first to know when we launch. Enable launch news and booking, wallet and membership alerts on this device.</p></article>`; updateServiceCount(); const button = container.querySelector("#kwaHomeCareNotify"); const status = container.querySelector("#kwaHomeCareNotifyStatus"); button.addEventListener("click", async () => { if(button.disabled) return; const auth = window.KwikkwashAuth; if(!auth?.enableNotifications || !auth?.requireBookingIdentity){showToast("Verification is loading. Please try again.");return;} button.disabled=true; button.style.background="#555555"; button.style.color="#ffffff"; button.style.cursor="not-allowed"; button.innerHTML=`<i class="fas fa-circle-notch fa-spin"></i> Please wait...`; let enabled=false; let nextLabel="Notify Me"; try { let user=auth.getUser?.(); if(!user?.phone_verified || !user?.phone){user=await auth.requireBookingIdentity("");if(!user?.phone_verified || !user?.phone || !button.isConnected)return;if(window.Notification?.permission==="default"){nextLabel="Enable Notifications";status.textContent="Mobile verified. Tap Enable Notifications to finish.";return;}} if(!button.isConnected)return;const result=await auth.enableNotifications();if(!button.isConnected)return;enabled=result?.mode==="enabled";if(enabled){button.style.background="#256b49";button.innerHTML=`<i class="fas fa-check-circle"></i> Notifications Enabled`;status.textContent="You are all set! Alerts are enabled on this device.";}else{status.textContent=result?.mode==="blocked"?"Allow notifications in your browser site settings, then try again.":result?.message||"Could not enable notifications. Please retry.";}}catch(error){if(button.isConnected)status.textContent="Could not enable notifications. Please try again.";}finally{if(button.isConnected&&!enabled){button.disabled=false;button.style.background="#e8b944";button.style.color="#171717";button.style.cursor="pointer";button.innerHTML=`<i class="fas fa-bell"></i> ${nextLabel}`;}} }); }

async function selectSingleService(card, checkbox) {
    if (!card || !checkbox) return;

    const serviceName = checkbox.dataset.serviceName || checkbox.dataset.code || card.dataset.code || "this service";
    let requirements = [];

    try {
        requirements = JSON.parse(card.dataset.requirements || "[]");
    } catch (error) {
        requirements = [];
    }

    const confirmed = await showServiceRequirementsPopup(serviceName, requirements);
    if (!confirmed) {
        return;
    }

    const nextCode = Number(checkbox.dataset.serviceId);
    const previousCode = selectedServices[0]?.id || 0;
    const shouldShowUpdatedToast = Boolean(previousCode && previousCode !== nextCode);

    document.querySelectorAll(".service-checkbox-input").forEach(input => {
        input.checked = input === checkbox;
    });

    document.querySelectorAll(".service-card").forEach(serviceCard => {
        const isSelected = serviceCard === card;
        serviceCard.classList.toggle("selected", isSelected);
        serviceCard.classList.remove("flipped");
    });

    checkbox.dispatchEvent(new Event('change', { bubbles: true }));

    if (window.navigator?.vibrate) {
        window.navigator.vibrate([120, 40, 120]);
    }

    if (shouldShowUpdatedToast) {
        showToast("Service updated !");
    }
}

function handleServiceSelection(e) {
    const code = e.target.dataset.code;
    const id = Number(e.target.dataset.serviceId);
    if(!Number.isSafeInteger(id)||id<=0){ showToast("Refresh the service catalog"); return; }
    const price = parseFloat(e.target.dataset.price);
    const units = e.target.dataset.units;
    const partnerCode = e.target.dataset.partnerCode || "";

    if (e.target.checked) {
        selectedServices = [{
            id, vehicle_category: normalizeVehicleType(currentVehicleType),
            code, 
            price,
            units: units ? parseInt(units) : null,
            display_name: e.target.dataset.serviceName || "",
            partner_code: partnerCode
        }];

        e.target.closest(".service-card")?.classList.add('selected');
    } else {
        selectedServices = selectedServices.filter(s => s.id !== id);
        e.target.closest(".service-card")?.classList.remove('selected');
    }

    updateTotal();
    updateServiceCount();
    
    if (selectedServices.length > 0) {
        const cityValue = document.getElementById("cityDropdown").value;
        const cityToUse = cityValue === "Other" ? (currentCity || "Rampur") : cityValue;
        
        loadSlotsForCity(cityToUse);
        
        const slotsSection = document.getElementById("slotsSection");
        if (slotsSection) slotsSection.style.display = 'block';
    } else {
        document.getElementById("slotsContainer").innerHTML = '';
        const slotsSection = document.getElementById("slotsSection");
        if (slotsSection) slotsSection.style.display = 'none';
        window.__slotData = null;
    }
    
    // Auto scroll to slots after service selection
    setTimeout(() => {
        document.getElementById("slotsSection")?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }, 400);
}

function updateServiceCount() {
    const countEl = document.getElementById("service-count");
    if (countEl) {
        countEl.textContent = `${selectedServices.length} selected`;
    }
    document.body.classList.toggle("has-selected-service", selectedServices.length > 0);
}

function updateTotal() {
    checkoutQuote = null;
    renderPricingBreakdown();
}

function clearSelectedServices() {
    selectedServices = [];
    resetBookingAddons();
    document.querySelectorAll(".service-checkbox-input").forEach(cb => {
        cb.checked = false;
    });
    document.querySelectorAll(".service-card").forEach(card => {
        card.classList.remove("selected");
    });
    updateTotal();
    updateServiceCount();
}

async function loadServicesForCity(city) {
    currentCity = city;
    if (serviceMenuTransitionTimer) {
        clearTimeout(serviceMenuTransitionTimer);
        serviceMenuTransitionTimer = null;
    }
    const loaderStartedAt = performance.now();
    showPremiumServicesLoader("Preparing services in your city");
    
    let services; try { services = await fetchServices(city); } catch (error) { if (currentCity === city) showServicesRetry(() => loadServicesForCity(city)); return; } if (currentCity !== city) return;
    const remainingLoaderTime = Math.max(0, 180 - (performance.now() - loaderStartedAt));
    if (remainingLoaderTime) {
        await new Promise(resolve => setTimeout(resolve, remainingLoaderTime));
    }
    const vehicleTypes = getVehicleTypesFromServices(services);
    const preferredVehicleType = normalizeVehicleType(currentVehicleType || getSavedVehicleType());
    const resolvedVehicleType = resolveProCleanSelection(vehicleTypes, preferredVehicleType);

    window.__currentCityServices = services;
    populateVehicleTypeOptions(vehicleTypes, resolvedVehicleType);
    syncVehicleTypeSelection(resolvedVehicleType, { persist: false });
    if (resolvedVehicleType === HOME_CARE_PREVIEW_VALUE) {
        renderServices(services);
        revealRenderedServiceCards();
    } else if (!services.length) {
        showCityEntryPrompt(`Services coming soon in ${city}`);
    } else if (resolvedVehicleType) {
        renderServices(services);
        revealRenderedServiceCards();
    } else {
        showVehicleTypePrompt();
    }
    
    document.getElementById("slotsContainer").innerHTML = '';
    const slotsSection = document.getElementById("slotsSection");
    if (slotsSection) slotsSection.style.display = 'none';
    
    document.getElementById("userFormContainer").style.display = 'none';
    window.__slotData = null;
}

async function loadSlotsForCity(city) {
    if (!city || selectedServices.length === 0) return;
    
    const slotsContainer = document.getElementById("slotsContainer"); if (!slotsContainer) return; const requestId = Symbol(); slotsContainer.kwaRequestId = requestId; const requestCity = currentCity; window.__slotData = null; window.__selectedSlot = null; checkoutQuote = null; const userForm = document.getElementById("userFormContainer"); if (userForm) userForm.style.display = "none";
    
    slotsContainer.innerHTML = `
        <div class="loading-container">
            <div class="loading-spinner"></div>
            <div class="loading-text">
                <i class="fas fa-clock"></i>
                Finding available slots...
            </div>
        </div>
    `;
    
    try {
        const actualCity = city === "Other"
            ? (currentCity || "Rampur")
            : (city.startsWith("Other,") ? city.split(",")[1] : city);
        
        const res = await fetchPublicApi(`${BASE_URL}/kwikkwash/slots?city=${encodeURIComponent(actualCity)}`);
        
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        
        if (slotsContainer.kwaRequestId !== requestId || currentCity !== requestCity || !selectedServices.length) return; const slotData = res.data; if (!slotData || (!Array.isArray(slotData.today) && !Array.isArray(slotData.tomorrow))) throw new Error("Invalid slot response");
        
        if (!slotData || (!slotData.today?.length && !slotData.tomorrow?.length)) {
            slotsContainer.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-calendar-times"></i>
                    <p>No slots available for this city</p>
                    <p class="hint">Please try another date or contact support</p>
                </div>
            `;
            return;
        }

        window.__slotData = slotData;
        renderSlots(slotData);
        const slotsSection = document.getElementById("slotsSection");
        if (slotsSection) slotsSection.style.display = 'block';

    } catch (error) {
        if (slotsContainer.kwaRequestId !== requestId || currentCity !== requestCity || !selectedServices.length) return; console.warn("Slots temporarily unavailable");
        slotsContainer.innerHTML = `
            <div class="error-message">
                <i class="fas fa-exclamation-circle"></i>
                <p>${navigator.onLine === false ? "You are offline. Please reconnect." : "Unable to load slots. Please try again."}</p>
                <button type="button" class="retry-btn">
                    <i class="fas fa-sync-alt"></i> Retry
                </button>
            </div>
        `; slotsContainer.querySelector(".retry-btn")?.addEventListener("click", event => { event.currentTarget.disabled = true; loadSlotsForCity(city); });
    }
}

function renderSlots(slotData) {
    const container = document.getElementById("slotsContainer");
    
    const sortSlots = (slots) => slots.sort((a, b) => (a.slot_order ?? 999) - (b.slot_order ?? 999));

    const todaySlots = sortSlots(slotData.today || []);
    const tomorrowSlots = sortSlots(slotData.tomorrow || []);
    
    // Filter available slots for count
    const availableTodayCount = todaySlots.filter(slot => {
        const isFull = (slot.fill_percent ?? 0) >= 100 || 
                      slot.status?.toLowerCase() === 'full' || 
                      slot.manual_hold === 1;
        return !isFull;
    }).length;
    
    const availableTomorrowCount = tomorrowSlots.filter(slot => {
        const isFull = (slot.fill_percent ?? 0) >= 100 || 
                      slot.status?.toLowerCase() === 'full' || 
                      slot.manual_hold === 1;
        return !isFull;
    }).length;

    let html = `
        <div class="slot-tabs">
            <button class="tab-btn active" data-tab="today">
                Today
                <span class="slot-count">${availableTodayCount}</span>
            </button>
            <button class="tab-btn" data-tab="tomorrow">
                Tomorrow
                <span class="slot-count">${availableTomorrowCount}</span>
            </button>
        </div>
        
        <div id="todaySlots" class="slots-panel" style="display: block;">
            <div class="slots-grid">
                ${renderSlotCards(todaySlots, 'today')}
            </div>
        </div>
        
        <div id="tomorrowSlots" class="slots-panel" style="display: none;">
            <div class="slots-grid">
                ${renderSlotCards(tomorrowSlots, 'tomorrow')}
            </div>
        </div>
    `;
    
    container.innerHTML = html;
    
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            const tab = this.dataset.tab;
            
            document.querySelectorAll('.tab-btn').forEach(b => {
                b.classList.remove('active');
            });
            this.classList.add('active');
            
            document.querySelectorAll('.slots-panel').forEach(panel => {
                panel.style.display = 'none';
            });
            document.getElementById(`${tab}Slots`).style.display = 'block';
        });
    });
}

function renderSlotCards(slots, dayType) {
    if (slots.length === 0) {
        return '<div class="empty-state" style="grid-column: 1/-1;"><p>No slots available</p></div>';
    }

    return slots.map(slot => {
        const isFull = (slot.fill_percent ?? 0) >= 100 || 
                      slot.status?.toLowerCase() === 'full' || 
                      slot.manual_hold === 1;
        const fillPercentage = Math.max(0, Math.min(100, Number(slot.fill_percent) || 0));
        
        return `
            <div class="slot-card ${isFull ? 'unavailable' : 'available'}" 
                data-slot-id="${escapeBookingMarkup(slot.id)}"
                data-slot-start="${escapeBookingMarkup(formatTime(slot.start_time))}"
                data-slot-end="${escapeBookingMarkup(formatTime(slot.end_time))}"
                data-day="${escapeBookingMarkup(dayType)}"
                data-disabled="${isFull ? 'true' : 'false'}"
                onclick="selectSlot(this)">
                
                <div class="slot-check">&#10003;</div>
                <div class="slot-label">Arrival Window</div>
                <div class="slot-time">${escapeBookingMarkup(formatTime(slot.start_time))}</div>
                <div class="slot-to-text">to</div>
                <div class="slot-range">${escapeBookingMarkup(formatTime(slot.end_time))}</div>
                
                <div class="slot-fill">
                    <div class="slot-fill-bar" style="width: ${fillPercentage}%;"></div>
                </div>
                
                <div class="slot-status-badge">
                    ${isFull ? 'Full' : 'Available'}
                </div>
            </div>
        `;
    }).join('');
}

function selectSlot(element) {
    // Show popup for full slots instead of toast
    if (element.dataset.disabled === "true") {
        showSlotFullPopup();
        return;
    }
    
    document.querySelectorAll('.slot-card').forEach(card => {
        if (card.dataset.disabled !== "true") {
            card.classList.remove('selected');
        }
    });
    
    element.classList.add('selected');
    
    // Strong vibration pattern on select
    if (window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate([120, 40, 120]);
    }
    
    window.__selectedSlot = {
        id: element.dataset.slotId,
        start_time: element.dataset.slotStart,
        end_time: element.dataset.slotEnd,
        slot_name: `${element.dataset.slotStart} - ${element.dataset.slotEnd}`,
        day: element.dataset.day
    };
    
    // Show toast message
    showToast(`Our team will arrive between ${element.dataset.slotStart} - ${element.dataset.slotEnd}`);
    
    // Auto-form when slot selected and services exist
    if (selectedServices.length > 0) {
        setTimeout(() => {
            showUserFormOnPage();
        }, 400);
    }
}

function handleNextClick() {
    const cityValue = document.getElementById("cityDropdown").value;
    const otherCity = document.getElementById("otherCityInput").value.trim();

    if (cityValue === "Other") {
        if (!otherCity) {
            alert("Please enter your city name");
            return;
        }
        
        if (selectedServices.length === 0) {
            alert("Please select at least one service");
            return;
        }

        window.__selectedSlot = { id: null, slot_name: "No Slot", day: "other" };
        showUserFormOnPage();
        return;
    }

    if (selectedServices.length === 0) {
        alert("Please select at least one service");
        return;
    }

    if (!window.__selectedSlot) {
        alert("Please select a time slot");
        return;
    }

    showUserFormOnPage();
}

function showUserFormOnPage() {
    const slotsSection = document.getElementById("slotsSection");
    if (slotsSection) slotsSection.style.display = 'none';
    
    const container = document.getElementById("userFormContainer");
    const dropdown = document.getElementById("cityDropdown");
    const otherInput = document.getElementById("otherCityInput");
    let city = dropdown.value === "Other" ? otherInput.value.trim() : dropdown.value;
    const savedAddress = getDisplayAddress(window.__selectedMapAddress || window.__selectedMapAddressRaw || "");
    const defaultAddress = savedAddress ? savedAddress : `${city}, `;

    container.innerHTML = `
        <div class="booking-form">
            <div class="edit-slot-bar" onclick="editSlot()">
                <i class="fas fa-arrow-left"></i>
                <span>Edit Slot</span>
            </div>
            
            <h3 style="color: #F6C84C; margin-bottom: 1.5rem;">
                <i class="fas fa-user"></i> Your Details
            </h3>
            
            <div class="form-group">
                <label class="form-label">
                    <i class="fas fa-mobile-alt"></i> Mobile Number
                </label>
                <input type="tel" id="userPhone" maxlength="10" 
                       class="form-input" placeholder="Enter 10-digit mobile number">
            </div>

            <div class="form-group">
                <label class="form-label">
                    <i class="fas fa-map-marker-alt"></i> Complete Address
                </label>
                <textarea id="userAddress" rows="3" 
                          class="form-input" placeholder="Enter your complete address">${escapeBookingMarkup(defaultAddress)}</textarea>
                <button id="mapSelectBtn" type="button" class="map-select-btn">
                    <i class="fas fa-map-marker-alt"></i> Set on Map
                </button>
                <div id="savedAddressSuggestions" class="saved-address-suggestions" hidden></div>
            </div>

            <div class="form-group">
                <label class="form-label">
                    <i class="fas fa-pen"></i> Instructions (Optional)
                </label>
                <textarea id="userInstructions" rows="2" 
                          class="form-input" placeholder="Any specific instructions for our team"></textarea>
            </div>


            <button class="next-btn" id="confirmBookingBtn" style="width: 100%;">
                <i class="fas fa-check-circle"></i> Review Booking
            </button>
        </div>
    `;

    container.style.display = 'block';
    
    setTimeout(() => {
        container.scrollIntoView({ 
            behavior: "smooth", 
            block: "center" 
        });
    }, 300);
    
    
    // Attach map button handler
    document.getElementById("mapSelectBtn").onclick = openMapPopup;
    document.getElementById("confirmBookingBtn").onclick = async event => { const button = event.currentTarget; if (button.disabled || kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return; const oldHTML = button.innerHTML; const oldStyle = button.getAttribute("style"); const oldBusy = button.getAttribute("aria-busy"); button.disabled = true; button.setAttribute("aria-busy","true"); button.innerHTML = '<i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> Reviewing Booking...'; Object.entries({background:"#555555",color:"#ffffff",opacity:"1","box-shadow":"none",filter:"none",transform:"none",animation:"none","border-color":"#555555",cursor:"not-allowed"}).forEach(([key,value])=>button.style.setProperty(key,value,"important")); try { checkoutUseCoins = true; await showBookingConfirmPopup("enhance"); } finally { button.innerHTML = oldHTML; if(oldStyle === null) button.removeAttribute("style"); else button.setAttribute("style",oldStyle); if(oldBusy === null) button.removeAttribute("aria-busy"); else button.setAttribute("aria-busy",oldBusy); button.disabled = false; } };

const addressField = document.getElementById("userAddress");

if (addressField) {
    addressField.addEventListener("input", () => {
        const mapAddress = window.__selectedMapAddress || window.__selectedMapAddressRaw || "";
        if (normalizedAddressKey(addressField.value) === normalizedAddressKey(mapAddress)) return;
        selectedMapLat = null;
        selectedMapLng = null;
        window.__selectedMapAddress = null;
        window.__selectedMapAddressRaw = null;
        window.__selectedMapCoords = null;
    });

    addressField.addEventListener("pointerdown", (event) => {
        const shouldOpenMap =
            window.matchMedia("(max-width: 768px)").matches &&
            event.pointerType !== "mouse" &&
            Date.now() >= addressMapLockUntil;

        if (!shouldOpenMap) return;

        // Prevent the textarea from receiving focus before the map opens on touch devices.
        event.preventDefault();
        addressMapLockUntil = Date.now() + ADDRESS_MAP_LOCK_MS;
        openMapPopup();
    });

    addressField.addEventListener("click", () => {
        const now = Date.now();

        if (now >= addressMapLockUntil) {
            addressMapLockUntil = now + ADDRESS_MAP_LOCK_MS;
            openMapPopup();
        }
    });
}

    const phoneInput = document.getElementById("userPhone");
    if (phoneInput) {
        phoneInput.addEventListener("input", (event) => {
            const nextValue = normalizePhoneNumber(event.target.value);
            event.target.value = nextValue;
        });
    }

    window.KwikkwashAuth?.syncBookingFields?.();
    const defaultSavedAddress = window.KwikkwashAuth?.getUser?.()?.addresses?.find(address => address.is_default);
    const currentAddressValue = document.getElementById("userAddress")?.value.trim() || "";
    if (defaultSavedAddress && (!currentAddressValue || currentAddressValue.endsWith(","))) {
        setBookingAddress(defaultSavedAddress);
    }
    renderSavedAddressSuggestions();
}

function editSlot() {
    hideUserForm();
    
    setTimeout(() => {
        const slotsSection = document.getElementById("slotsSection");
        slotsSection.scrollIntoView({ 
            behavior: "smooth", 
            block: "center" 
        });
        
        // Restore selected slot highlight
        if (window.__selectedSlot) {
            document.querySelectorAll('.slot-card').forEach(card => {
                if (card.dataset.slotId === window.__selectedSlot.id) {
                    card.classList.add('selected');
                }
            });
        }
    }, 300);
}

function hideUserForm() {
    document.getElementById("userFormContainer").style.display = 'none';
    document.getElementById("userFormContainer").innerHTML = '';
    const slotsSection = document.getElementById("slotsSection");
    if (slotsSection) slotsSection.style.display = 'block';
}

async function reverseGeocodeLocation(lat, lng) {
    await waitForGoogleMapsReady(12000);
    if (!window.google?.maps) {
        return {
            formattedAddress: "",
            cityName: ""
        };
    }

    if (!geocoder) {
        geocoder = new google.maps.Geocoder();
    }

    try {
        const response = await geocoder.geocode({
            location: { lat, lng }
        });
        const result = response.results?.[0];

        return {
            formattedAddress: result?.formatted_address || "",
            cityName: extractCityFromAddressComponents(result?.address_components || [])
        };
    } catch (error) {
        console.error("Reverse geocoding error:", error);
        return {
            formattedAddress: "",
            cityName: ""
        };
    }
}

async function geocodeCityName(cityName) {
    const query = (cityName || "").trim();
    if (!query || !(await waitForGoogleMapsReady(12000))) return null;

    if (!geocoder) {
        geocoder = new google.maps.Geocoder();
    }

    try {
        const response = await geocoder.geocode({ address: query });
        const location = response.results?.[0]?.geometry?.location;
        if (!location) return null;

        return {
            lat: location.lat(),
            lng: location.lng()
        };
    } catch (error) {
        console.error("City geocoding error:", error);
        return null;
    }
}

async function getSelectedCityCoordinates() {
    const dropdown = document.getElementById("cityDropdown");
    const selectedValue = dropdown?.value;
    const otherInputValue = document.getElementById("otherCityInput")?.value.trim();
    const cityName = selectedValue === "Other"
        ? (otherInputValue || currentCity || DEFAULT_CITY)
        : (selectedValue || currentCity || DEFAULT_CITY);

    if (!cityName) return null;

    return await geocodeCityName(`${cityName}, India`) || await geocodeCityName(cityName);
}

async function getPreferredMapCenter() {
    if (selectedMapLat && selectedMapLng) {
        return {
            lat: selectedMapLat,
            lng: selectedMapLng
        };
    }

    const liveLocation = await getUserLocation();
    if (liveLocation?.lat && liveLocation?.lng) {
        userLocation = liveLocation;
        return liveLocation;
    }

    if (userLocation?.lat && userLocation?.lng) {
        return userLocation;
    }

    const selectedCityCoords = await getSelectedCityCoordinates();
    if (selectedCityCoords) return selectedCityCoords;

    return getDefaultCoordinates();
}

function updateCurrentMapCenter() {
    if (!map) return;

    const center = map.getCenter(); if (!center) return;
    currentMapCenter = {
        lat: center.lat(),
        lng: center.lng()
    };
}

function centerMapOn(coords, zoom = 16) {
    if (!map || !coords) return;

    map.setCenter(coords);
    map.setZoom(zoom);
    currentMapCenter = { ...coords };
}

function setActiveMapTypeButton(type) {
    document.querySelectorAll(".map-type-btn").forEach(button => {
        button.classList.toggle("active", button.dataset.mapType === type);
    });
}

function setActiveMapThemeButton(theme) {
    const button = document.getElementById("mapThemeToggle");
    if (!button) return;

    button.classList.add("active");
    button.dataset.mapTheme = theme;
    button.innerHTML = theme === "dark"
        ? '<i class="fas fa-moon"></i> Dark'
        : '<i class="fas fa-sun"></i> Light';
}

function toggleMapTheme(theme) {
    if (!map) return;
    map.setOptions({
        styles: theme === "dark" ? darkStyle : lightStyle
    });
    setActiveMapThemeButton(theme);
}

function setMapType(type) {
    if (!map) return;

    if (type === "satellite") {
        map.setMapTypeId("hybrid");
        setActiveMapTypeButton("satellite");
        return;
    }

    if (type === "terrain") {
        map.setMapTypeId("terrain");
        setActiveMapTypeButton("terrain");
        return;
    }

    map.setMapTypeId("roadmap");
    setActiveMapTypeButton("roadmap");
}

function bindMapUiControls() {
    if (mapControlsBound) return;

    document.getElementById("mapZoomIn")?.addEventListener("click", () => {
        if (map) {
            map.setZoom((map.getZoom() || 16) + 1);
        }
    });

    document.getElementById("mapZoomOut")?.addEventListener("click", () => {
        if (map) {
            map.setZoom((map.getZoom() || 16) - 1);
        }
    });

    document.getElementById("mapCurrentLocation")?.addEventListener("click", async () => {
        const liveLocation = await getUserLocation();
        const fallbackLocation = liveLocation || userLocation || currentMapCenter || getDefaultCoordinates();

        if (!fallbackLocation) {
            showToast("Current location is not available");
            return;
        }

        resetMapPinVisualState();
        if (liveLocation) {
            userLocation = liveLocation;
        }
        centerMapOn({
            lat: fallbackLocation.lat,
            lng: fallbackLocation.lng
        });
        playMapPinWaveOnly({ vibratePattern: [8, 10, 16] });
    });

    document.querySelectorAll(".map-type-btn").forEach(button => {
        button.addEventListener("click", () => {
            setMapType(button.dataset.mapType);
        });
    });

    document.getElementById("mapThemeToggle")?.addEventListener("click", () => {
        const button = document.getElementById("mapThemeToggle");
        const nextTheme = button?.dataset.mapTheme === "dark" ? "light" : "dark";
        toggleMapTheme(nextTheme);
    });

    document.getElementById("enterManuallyBtn")?.addEventListener("click", () => {
        closeMapPopup();

        const addressField = document.getElementById("userAddress");
        if (addressField) {
            addressField.focus();
            addressField.setSelectionRange(
                addressField.value.length,
                addressField.value.length
            );
        }
    });

    document.getElementById("mapFooterToggle")?.addEventListener("click", () => {
        const tools = document.getElementById("mapFooterTools");
        if (!tools) return;

        const shouldCollapse = !tools.classList.contains("collapsed");
        setMapFooterCollapsed(shouldCollapse);

        mapFooterAutoCollapseLocked = true;
        clearTimeout(mapFooterCollapseTimer);
    });

    document.querySelector(".map-popup-footer")?.addEventListener("click", (event) => {
        const tools = document.getElementById("mapFooterTools");
        if (!tools || !tools.classList.contains("collapsed")) return;

        if (event.target.closest("#mapFooterToggle")) return;
        if (event.target.closest("#confirmMapLocation")) return;

        setMapFooterCollapsed(false);
        mapFooterAutoCollapseLocked = true;
        clearTimeout(mapFooterCollapseTimer);
    });

    mapControlsBound = true;
}

function initPinMotion() {
    const root = document.getElementById("pinFx");
    const arrow = document.getElementById("pinArrowGroup");
    const mainRipple = document.getElementById("pinRippleMain");
    const outerRipple = document.getElementById("pinRippleOuter");
    const thirdRipple = document.getElementById("pinRippleThird");
    const shadow = document.getElementById("pinShadowEllipse");
    const cssPin = document.getElementById("cssPin");

    if (!root || !arrow || !mainRipple || !outerRipple || !thirdRipple || !shadow || !cssPin) return;

    pinMotionState = { root, arrow, mainRipple, outerRipple, thirdRipple, shadow, cssPin };
}

function resetMapPinVisualState() {
    const pin = document.getElementById("cssPin");
    if (!pin) return;

    pin.classList.remove("drag-active", "drop-flip");
    pin.style.opacity = "1";
    void pin.offsetWidth;
}

function playMapPinWaveOnly({ vibratePattern = null, keepPinMotion = false } = {}) {
    if (!pinMotionState) initPinMotion();
    if (!pinMotionState) return Promise.resolve();

    if (!keepPinMotion) {
        resetMapPinVisualState();
    }

    const { root, arrow, mainRipple, outerRipple, thirdRipple, shadow, cssPin } = pinMotionState;
    const animatedNodes = [root, arrow, mainRipple, outerRipple, thirdRipple, shadow];
    animatedNodes.forEach(node => node.getAnimations().forEach(animation => animation.cancel()));

    root.style.opacity = "1";
    cssPin.style.opacity = "1";
    arrow.style.opacity = "0";
    mainRipple.style.opacity = "0";
    outerRipple.style.opacity = "0";
    thirdRipple.style.opacity = "0";
    shadow.style.opacity = "0";

    shadow.animate(
        [
            { transform: "scale(0.72)", opacity: 0.14 },
            { transform: "scale(1.28)", opacity: 0.34, offset: 0.28 },
            { transform: "scale(1)", opacity: 0.18 }
        ],
        { duration: 560, fill: "forwards" }
    );

    mainRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.95, offset: 0.14 },
            { transform: "scale(5.2)", opacity: 0 }
        ],
        { duration: 700, delay: 0, fill: "forwards" }
    );

    outerRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.76, offset: 0.14 },
            { transform: "scale(4.15)", opacity: 0 }
        ],
        { duration: 620, delay: 120, fill: "forwards" }
    );

    thirdRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.58, offset: 0.14 },
            { transform: "scale(3.2)", opacity: 0 }
        ],
        { duration: 560, delay: 230, fill: "forwards" }
    );

    if (navigator.vibrate && Array.isArray(vibratePattern)) {
        navigator.vibrate(vibratePattern);
    }

    return new Promise(resolve => {
        setTimeout(() => {
            root.style.opacity = "0";
            resolve();
        }, 860);
    });
}

function playSharpPinDrop() {
    if (!pinMotionState) initPinMotion();
    if (!pinMotionState) return Promise.resolve();

    const { root, arrow, mainRipple, outerRipple, thirdRipple, shadow, cssPin } = pinMotionState;
    const animatedNodes = [root, arrow, mainRipple, outerRipple, thirdRipple, shadow];
    animatedNodes.forEach(node => node.getAnimations().forEach(animation => animation.cancel()));

    root.style.opacity = "1";
    cssPin.style.opacity = "0";
    arrow.style.opacity = "1";
    mainRipple.style.opacity = "0";
    outerRipple.style.opacity = "0";
    thirdRipple.style.opacity = "0";
    shadow.style.opacity = "0";

    arrow.animate(
        [
            { transform: "translateY(-54px) scale(0.68)", offset: 0, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
            { transform: "translateY(10px) scale(1.16)", offset: 0.42, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
            { transform: "translateY(-12px) scale(0.92)", offset: 0.62 },
            { transform: "translateY(4px) scale(1.04)", offset: 0.78 },
            { transform: "translateY(0) scale(1)", offset: 1 }
        ],
        { duration: 620, fill: "forwards" }
    );

    shadow.animate(
        [
            { transform: "scale(0.32)", opacity: 0.08 },
            { transform: "scale(1.9)", opacity: 0.68, offset: 0.46 },
            { transform: "scale(1)", opacity: 0.4 }
        ],
        { duration: 580, fill: "forwards" }
    );

    mainRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.95, offset: 0.14 },
            { transform: "scale(5.6)", opacity: 0 }
        ],
        { duration: 720, delay: 70, fill: "forwards" }
    );

    outerRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.8, offset: 0.14 },
            { transform: "scale(4.4)", opacity: 0 }
        ],
        { duration: 640, delay: 190, fill: "forwards" }
    );

    thirdRipple.animate(
        [
            { transform: "scale(0.82)", opacity: 0 },
            { transform: "scale(1)", opacity: 0.62, offset: 0.14 },
            { transform: "scale(3.35)", opacity: 0 }
        ],
        { duration: 580, delay: 310, fill: "forwards" }
    );

    if (navigator.vibrate) {
        navigator.vibrate([24, 12, 72, 16, 34]);
    }

    return new Promise(resolve => {
        setTimeout(() => {
            cssPin.style.opacity = "1";
            root.style.opacity = "0";
            resolve();
        }, 920);
    });
}

function setMapPinDragging(isDragging) {
    const pin = document.getElementById("cssPin");
    if (!pin) return;

    pin.classList.remove("drop-flip");
    pin.classList.toggle("drag-active", isDragging);
}

function playMapPinDropFlip() {
    const pin = document.getElementById("cssPin");
    if (!pin) return;

    pin.classList.remove("drag-active");
    pin.classList.remove("drop-flip");
    void pin.offsetWidth;
    pin.classList.add("drop-flip");

    if (navigator.vibrate) {
        navigator.vibrate([10, 8, 18]);
    }

    playMapPinWaveOnly({ keepPinMotion: true });
    setTimeout(() => pin.classList.remove("drop-flip"), 1420);
}

function setMapFooterCollapsed(collapsed) {
    const tools = document.getElementById("mapFooterTools");
    const toggle = document.getElementById("mapFooterToggle");
    const controls = document.querySelector(".map-floating-controls");
    if (!tools || !toggle) return;

    tools.classList.toggle("collapsed", collapsed);
    toggle.classList.toggle("collapsed", collapsed);
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    if (controls) {
        controls.classList.toggle("footer-collapsed", collapsed);
    }
}

function scheduleMapFooterAutoCollapse() {
    if (mapFooterAutoCollapseLocked) return;
    clearTimeout(mapFooterCollapseTimer);
    mapFooterCollapseTimer = setTimeout(() => {
        const tools = document.getElementById("mapFooterTools");
        const toggle = document.getElementById("mapFooterToggle");
        const activeEl = document.activeElement;
        if ((tools && tools.contains(activeEl)) || toggle === activeEl) {
            scheduleMapFooterAutoCollapse();
            return;
        }
        setMapFooterCollapsed(true);
    }, 3000);
}

function scheduleMapSearch(query, delayMs = 1000) {
    clearTimeout(mapSearchTimer);
    const trimmedQuery = (query || "").trim();

    if (!trimmedQuery || trimmedQuery.length < 3) return;

    mapSearchTimer = setTimeout(async () => {
        if (!window.google?.maps) return;
        if (!document.getElementById("mapPopup")?.classList.contains("show")) return;

        if (trimmedQuery === mapSearchLastQuery) return;
        mapSearchLastQuery = trimmedQuery;

        if (!geocoder) {
            geocoder = new google.maps.Geocoder();
        }

        try {
            const response = await geocoder.geocode({ address: trimmedQuery });
            const location = response.results?.[0]?.geometry?.location;
            if (!location) return;

            centerMapOn({
                lat: location.lat(),
                lng: location.lng()
            });
        } catch (error) {
            console.error("Auto search geocode error:", error);
        }
    }, delayMs);
}

function ensureMapInitialized() {
    if (!googleMapsReady || !window.google?.maps) return false;

    const defaultCoords = currentMapCenter || userLocation || getDefaultCoordinates();

    if (!map) {
        map = new google.maps.Map(document.getElementById("mapContainer"), {
            center: defaultCoords,
            zoom: 16,
            disableDefaultUI: true,
            zoomControl: false,
            gestureHandling: "greedy",
            keyboardShortcuts: false,
            mapTypeControl: false,
            fullscreenControl: true,
            streetViewControl: false,
            styles: darkStyle
        });

        initPinMotion();
        map.setOptions({
            draggable: true,
            gestureHandling: "greedy"
        });

        geocoder = new google.maps.Geocoder();
        map.addListener("dragstart", () => {
            setMapPinDragging(true);
        });

        map.addListener("drag", () => {
            updateCurrentMapCenter();
        });

        map.addListener("center_changed", () => {
            updateCurrentMapCenter();
        });

        map.addListener("dragend", () => {
            playMapPinDropFlip();
            updateCurrentMapCenter();
        });

        const searchInput = document.getElementById("mapSearch");
        mapSearchBox = new google.maps.places.SearchBox(searchInput);
        searchInput.setAttribute("autocomplete", "off");
        if (!searchInput.dataset.autoSearchBound) {
            searchInput.addEventListener("input", () => {
                scheduleMapSearch(searchInput.value, 1000);
            });
            searchInput.dataset.autoSearchBound = "true";
        }
        map.addListener("bounds_changed", () => {
            mapSearchBox.setBounds(map.getBounds());
        });

        mapSearchBox.addListener("places_changed", () => {
            const places = mapSearchBox.getPlaces();
            const place = places?.[0];
            const location = place?.geometry?.location;

            if (!location) return;

            centerMapOn({
                lat: location.lat(),
                lng: location.lng()
            });
        });

        bindMapUiControls();
        setMapType("roadmap");
        toggleMapTheme("dark");
    } else {
        google.maps.event.trigger(map, "resize");
    }

    return true;
}

function initMap() {
    window.googleMapsReady = true;
    googleMapsReady = true;
    if (document.getElementById("mapPopup")?.classList.contains("show")) {
        ensureMapInitialized();
    }
}

function resetMapRuntimeState() {
    clearTimeout(mapFooterCollapseTimer);
    clearTimeout(mapSearchTimer);
    mapFooterCollapseTimer = null;
    mapSearchTimer = null;
    mapSearchLastQuery = "";
    mapFooterAutoCollapseLocked = false;
    currentMapCenter = null;

    const searchInput = document.getElementById("mapSearch");
    if (searchInput) {
        searchInput.value = "";
    }

    if (window.google?.maps && map) {
        google.maps.event.clearInstanceListeners(map);
    }

    map = null;
    mapSearchBox = null;
    geocoder = null;
}

async function openMapPopup() {
    if (!googleMapsReady) showToast("Preparing your map...");
    if (!(await waitForGoogleMapsReady(12000))) {
        addressMapLockUntil = 0;
        showToast("Map temporarily unavailable. Please try again.");
        return;
    }
    if (document.getElementById("mapPopup")?.classList.contains("show")) return;
    const popup = document.getElementById("mapPopup");
    popup.classList.add("show");

    setMapFooterCollapsed(false);
    mapFooterAutoCollapseLocked = false;
    scheduleMapFooterAutoCollapse();

    const pin = document.querySelector(".map-center-pin");
    if (pin) {
        pin.classList.remove("drop-animation");
        pin.classList.add("pick-animation");
        setTimeout(() => pin.classList.remove("pick-animation"), 300);
    }

    if (!ensureMapInitialized()) {
        popup.classList.remove("show");
        showToast("Map is still loading. Please wait a moment.");
        return;
    }

    const preferredCoords = await getPreferredMapCenter();

    setTimeout(() => {
        centerMapOn(preferredCoords);
    }, 100);
}

function closeMapPopup() {
    const mapPopup = document.getElementById("mapPopup");
    if (!mapPopup) return;

    resetMapRuntimeState();
    mapPopup.classList.remove("show");
}

function triggerMapPinConfirmFeedback() {
    return playSharpPinDrop();
}

function showRangeConfirmPopup(message) {
    const popup = document.getElementById("rangeConfirmPopup");
    const messageEl = document.getElementById("rangeConfirmMessage");
    const cancelBtn = document.getElementById("rangeCancelBtn");
    const proceedBtn = document.getElementById("rangeProceedBtn");

    messageEl.textContent = message;

    return new Promise((resolve) => {
        const cleanup = (result) => {
            popup.classList.remove("show");
            cancelBtn.onclick = null;
            proceedBtn.onclick = null;
            resolve(result);
        };

        cancelBtn.onclick = () => cleanup(false);
        proceedBtn.onclick = () => cleanup(true);
        popup.classList.add("show");
    });
}

function closeRangeConfirmPopup() {
    const cancelBtn = document.getElementById("rangeCancelBtn");
    if (cancelBtn?.onclick) {
        cancelBtn.onclick();
        return;
    }
    document.getElementById("rangeConfirmPopup").classList.remove("show");
}

function commitConfirmedMapLocation(coords, rawAddress, displayAddress, addressField) {
    window.__selectedMapAddressRaw = rawAddress;
    window.__selectedMapAddress = displayAddress;
    window.__selectedMapCoords = coords;
    userLocation = coords;
    selectedMapLat = coords.lat;
    selectedMapLng = coords.lng;

    if (addressField) {
        addressField.value = displayAddress;
    }
}

async function confirmMapLocation() {
    const center = map?.getCenter?.();
    if (!center) { showToast("Map location unavailable. Please retry."); return; }
    const liveCenter = { lat: center.lat(), lng: center.lng() };

    if (!liveCenter?.lat || !liveCenter?.lng) {
        showToast("Move the map to choose a location");
        return;
    }

    const coords = { ...liveCenter };
    const addressData = await reverseGeocodeLocation(coords.lat, coords.lng);
    if (!addressData.formattedAddress) {
        showToast("Address could not be detected. Search or enter your full address.");
        return;
    }
    const addressField = document.getElementById("userAddress");
    const userPinnedAddress = addressData.formattedAddress;
    const displayAddress = getDisplayAddress(userPinnedAddress);
    const dropdown = document.getElementById("cityDropdown");
    const otherInput = document.getElementById("otherCityInput");
    const isOtherMode = dropdown?.value === "Other";
    const selectedCity = dropdown?.value === "Other" ? (currentCity || DEFAULT_CITY) : dropdown?.value;
    const currentCityPartners = getCityPartners(selectedCity);
    const withinCurrentRange = currentCityPartners.some(partner => isWithinRange(coords.lat, coords.lng, partner));

    if (isOtherMode) {
        await triggerMapPinConfirmFeedback();
        commitConfirmedMapLocation(coords, userPinnedAddress, displayAddress, addressField);

        if (addressData.cityName) {
            const resolvedCity = fuzzyMatchCity(addressData.cityName, availableCities);
            if (resolvedCity) {
                setDropdownToCity(resolvedCity);
                setOtherCityMode(false);
                await loadServicesForCity(resolvedCity);
            } else {
                await applyFallbackToOther(addressData.cityName);
            }
        } else {
            await applyFallbackToOther("");
        }

        closeMapPopup();
        showToast("Location updated");
        return;
    }

    if (withinCurrentRange) {
        await triggerMapPinConfirmFeedback();
        commitConfirmedMapLocation(coords, userPinnedAddress, displayAddress, addressField);

        closeMapPopup();
        showToast("Location updated");
        return;
    }

    const confirmed = await showRangeConfirmPopup(
        `This pin is outside ${selectedCity}'s active service zone. If you continue, we may need to refresh your city and selected services before checkout.`
    );

    if (!confirmed) {
        closeMapPopup();
        return;
    }

    clearSelectedServices();

    const partnerMatch = findNearestPartnerInRange(coords);
    if (partnerMatch?.city && availableCities.includes(partnerMatch.city)) {
        setDropdownToCity(partnerMatch.city);
        setOtherCityMode(false);
        await loadServicesForCity(partnerMatch.city);
    } else {
        setDropdownToCity("Other");
        setOtherCityMode(true, addressData.cityName || "");
        await loadServicesFromDefault();
    }

    commitConfirmedMapLocation(coords, userPinnedAddress, displayAddress, addressField);
    await triggerMapPinConfirmFeedback();
    closeMapPopup();
    showToast("Location updated");
}
/* ===== KWIKKWASH BOOKING REVIEW LOCK ===== */
let kwaBookingReviewInProgress = false;
async function showBookingConfirmPopup(stage = "enhance") { if (navigator.onLine === false) { showToast("You are offline. Reconnect and try again."); return; }
    if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
    kwaBookingReviewInProgress = true;
    try {
        if (stage !== "confirm") { stage = "enhance"; checkoutMembershipInitialized = false; checkoutQuote = null; } await showBookingConfirmPopupInternal(stage);
    } finally {
        kwaBookingReviewInProgress = false;
    }
}

function getBookingAddonContext() {
    const cityDropdown = document.getElementById("cityDropdown");
    const city = cityDropdown?.value === "Other"
        ? document.getElementById("otherCityInput")?.value.trim()
        : cityDropdown?.value;
    const services = selectedServices.map(service => String(service.code || "").trim()).filter(Boolean).sort();
    const subtotal = getPricingBreakdown().subtotal;
    return {
        city: city || currentCity || "",
        services,
        subtotal,
        eligibilityKey: `${String(city || currentCity || "").trim().toLowerCase()}|${services.map(value => value.toLowerCase()).join(",")}|${selectedServices.map(s=>s.id).join(",")}|${selectedServices[0]?.vehicle_category||""}`,
    };
}

function newBookingAddonSessionId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `kwa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function loadBookingAddons() {
    const context = getBookingAddonContext();
    if (!context.services.length || !context.city) return { enabled: false, items: [], initial_visible_count: 3 };
    syncBookingAddonEligibility(context);
    if (!checkoutAddonSessionId) checkoutAddonSessionId = newBookingAddonSessionId();
    checkoutAddonEligibilityKey = context.eligibilityKey;
    const cacheKey = `${context.eligibilityKey}|${context.subtotal}|${checkoutAddonSessionId}`;
    if (checkoutAddonCacheKey === cacheKey && checkoutAddonItems.length && Date.now() - checkoutAddonCacheAt < 30000) return { enabled: true, items: checkoutAddonItems, initial_visible_count: checkoutAddonVisibleCount || 3 };
    const params = new URLSearchParams({
        city: context.city,
        service_type: context.services.join(","),
        subtotal: String(context.subtotal),
        session_id: checkoutAddonSessionId,
    });
    const response = await window.KwikkwashAuth.authFetch(`/addons?${params.toString()}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Add-ons are temporarily unavailable");
    const liveContext = getBookingAddonContext(); if (cacheKey !== `${liveContext.eligibilityKey}|${liveContext.subtotal}|${checkoutAddonSessionId}`) return {enabled:false,items:[]}; checkoutAddonItems = Array.isArray(data.items) ? data.items : [];
    checkoutAddonVisibleCount = Math.max(1, Math.min(10, Number(data.initial_visible_count) || 3));
    const validIds = new Set(checkoutAddonItems.map(item => String(item.addon_id)));
    checkoutAddonSelectedIds = new Set(Array.from(checkoutAddonSelectedIds).filter(id => validIds.has(id)));
    checkoutAddonCacheKey = cacheKey;
    checkoutAddonCacheAt = Date.now();
    return data;
}

let checkoutAddonVisibleCount = 3;

function kwaQuoteMoney(value) {
    return "₹" + Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function kwaPriceSummaryMarkup(quote, preview = false) {
    const amount = Number(quote?.original_total);
    const payable = Number(quote?.payable_total);
    if (quote?.payable_total == null || quote?.payable_total === "" || !Number.isFinite(payable) || payable < 0) {
        return '<p class="kwa-quote-status">Price will be verified before confirmation.</p>';
    }
    const row = (name, value, sign = "", detail = "", color = "") => '<div class="kwa-price-row '+color+'"><span>'+escapeBookingMarkup(name)+(detail ? '<small>'+escapeBookingMarkup(detail)+'</small>' : '')+'</span><b>'+sign+kwaQuoteMoney(value)+'</b></div>';
    const added = Array.isArray(quote.addons) ? quote.addons.map(item => item.addon_service || "").filter(Boolean).join(" · ") : "";
    const discounts = [["Gold savings", quote.membership_discount], [String(quote.offer_code || "Offer discount"), quote.offer_discount], ["Kwikk Coins" + (Number(quote.wallet_coins_used) > 0 ? " (" + Number(quote.wallet_coins_used).toLocaleString("en-IN",{maximumFractionDigits:2}) + " coins)" : ""), quote.coin_discount]];
    return '<div class="kwa-price-summary"><div class="kwa-price-heading"><strong>Price breakdown</strong>'+(preview ? '<small>Current quote</small>' : '')+'</div><div class="kwa-price-lines">'+
        (quote?.original_total != null && quote.original_total !== "" && Number.isFinite(amount) && amount >= 0 ? row("Services", amount) : '<p class="kwa-quote-status">Service breakdown unavailable</p>')+
        (Number(quote.addons_total) > 0 || added ? row("Add-ons", Number(quote.addons_total || 0), "+", added) : "")+
        (Number(quote.membership_price) > 0 ? row("Gold membership", Number(quote.membership_price), "+") : "")+
        discounts.filter(([,value]) => Number.isFinite(Number(value)) && Number(value) > 0).map(([name,value]) => row(name, Number(value), "−", "", "is-saving")).join("")+
        '</div><div class="kwa-price-total"><span>'+(preview ? "Current payable" : "Final payable")+'</span><strong>'+kwaQuoteMoney(payable)+'</strong></div></div>';
}

function kwaEnhancePriceSlot() {
    return '<div class="kwa-enhance-price" data-kwa-price-preview aria-live="polite"><p class="kwa-quote-status">Checking price…</p></div>';
}

// Debounced non-committing quote preview. Final confirmation obtains a fresh quote.
function kwaBindPricePreview(popup, initialQuote) {
    const target = popup.querySelector("[data-kwa-price-preview]");
    if (!target) return;
    let revision = 0;
    let timer;
    const goldSelected = () => Boolean(popup.querySelector("#kwaChooseGold")?.checked);
    const selectionKey = () => JSON.stringify([goldSelected(), checkoutUseCoins, Array.from(checkoutAddonSelectedIds).sort(), getBookingAddonContext().eligibilityKey]);
    function show(quote, enabled) {
        if (!isBookingMembershipQuoteValid(quote, enabled)) throw new Error("Quote selection changed");
        target.innerHTML = kwaPriceSummaryMarkup(quote, true);
        const saving = popup.querySelector("[data-kwa-gold-saving]");
        if (saving && enabled) saving.textContent = Number(quote.membership_discount) > 0 ? "Gold savings on this quote: " + kwaQuoteMoney(quote.membership_discount) : "No Gold discount applies to the current quote.";
        const estimate = popup.querySelector("#kwaCoinsEstimate");
        if (estimate && checkoutUseCoins) estimate.textContent = kwaQuoteMoney(quote.coin_discount || 0);
        target.removeAttribute("aria-busy");
    }
    const refresh = () => {
        const current = ++revision;
        clearTimeout(timer);
        if (!target.isConnected || !popup.classList.contains("show")) return;
        const saving = popup.querySelector("[data-kwa-gold-saving]");
        if (saving) saving.textContent = goldSelected() ? "Checking Gold savings…" : "Add Gold to check updated savings.";
        target.setAttribute("aria-busy","true");
        const heading = target.querySelector(".kwa-price-heading small");
        if (heading) {
            heading.textContent = "Updating…";
        } else {
            target.innerHTML = '<p class="kwa-quote-status"><i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> Updating price…</p>';
        }
        timer = setTimeout(async () => {
            if (!target.isConnected || !popup.classList.contains("show") || kwaBookingSubmissionInProgress) return;
            const enabled = goldSelected();
            const key = selectionKey();
            try {
                const quote = await fetchCheckoutQuote(enabled, false);
                if (current !== revision || key !== selectionKey() || !target.isConnected || !popup.classList.contains("show")) return;
                show(quote, enabled);
            } catch (error) {
                if (current !== revision || !target.isConnected || !popup.classList.contains("show")) return;
                target.removeAttribute("aria-busy");
                target.innerHTML = '<p class="kwa-quote-status">Could not refresh price. <button type="button" data-kwa-retry-price>Retry</button></p>';
                target.querySelector("[data-kwa-retry-price]")?.addEventListener("click", refresh);
            }
        }, 240);
    };
    popup.onKwaRefreshPrice = refresh;
    try { show(initialQuote, goldSelected()); } catch (_) { refresh(); }
}

function updateBookingAddonSummary(container) {
    const selected = checkoutAddonItems.filter(item => checkoutAddonSelectedIds.has(String(item.addon_id)));
    const total = selected.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const count = container.querySelector("[data-kwa-addon-count]");
    const amount = container.querySelector("[data-kwa-addon-total]");
    if (count) count.textContent = selected.length ? `${selected.length} selected` : "Optional upgrades";
    if (amount) amount.textContent = `₹${total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

async function renderBookingAddons(popup, addonsTask = null) {
    const container = popup.querySelector("#kwaBookingAddons");
    if (!container) return;
    container.innerHTML = '<div class="kwa-addon-loading"><i class="fas fa-circle-notch fa-spin"></i> Finding useful upgrades…</div>';
    try {
        const result = addonsTask ? await addonsTask : {data: await loadBookingAddons()}; if (!container.isConnected) return; if (result.error) throw result.error; const data = result.data;
        if (!data.enabled || !checkoutAddonItems.length) { container.hidden = true; container.innerHTML = ""; return; }
        container.hidden = false;
        const initialCount = checkoutAddonVisibleCount;
        const visibleItems = checkoutAddonsExpanded ? checkoutAddonItems : checkoutAddonItems.slice(0, initialCount);
        const rows = visibleItems.map(item => {
            const id = String(item.addon_id);
            const checked = checkoutAddonSelectedIds.has(id);
            return `<label class="kwa-addon-row ${checked ? "is-selected" : ""}"><input type="checkbox" data-kwa-addon-id="${escapeBookingMarkup(id)}" ${checked ? "checked" : ""}><span class="kwa-addon-copy"><strong>${escapeBookingMarkup(item.addon_service)}</strong>${item.short_benefit ? `<small>${escapeBookingMarkup(item.short_benefit)}</small>` : ""}</span><span class="kwa-addon-action"><b>+₹${Number(item.price || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</b><span class="kwa-addon-check"><span class="kwa-addon-add"><i class="fas fa-plus" aria-hidden="true"></i> Add</span><span class="kwa-addon-added"><i class="fas fa-check" aria-hidden="true"></i> Added</span></span></span></label>`;
        }).join("");
        const hasMore = checkoutAddonItems.length > initialCount;
        container.innerHTML = `<section class="kwa-booking-addons"><header><span><i class="fas fa-wand-magic-sparkles"></i><b>Make your clean even better</b><small data-kwa-addon-count>Optional upgrades</small></span><strong data-kwa-addon-total>₹0</strong></header><div class="kwa-addon-list">${rows}</div>${hasMore ? `<button type="button" class="kwa-addon-more">${checkoutAddonsExpanded ? "Show less" : `View ${checkoutAddonItems.length - initialCount} more`}<i class="fas fa-chevron-${checkoutAddonsExpanded ? "up" : "down"}"></i></button>` : ""}</section>`;
        container.querySelectorAll("[data-kwa-addon-id]").forEach(input => input.addEventListener("change", event => {
            const id = String(event.currentTarget.dataset.kwaAddonId || ""); if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) { event.currentTarget.checked = checkoutAddonSelectedIds.has(id); return; } if (event.currentTarget.checked && !checkoutAddonSelectedIds.has(id) && checkoutAddonSelectedIds.size >= 20) { event.currentTarget.checked = false; showToast("You can select up to 20 add-ons."); return; }
            if (event.currentTarget.checked) checkoutAddonSelectedIds.add(id); else checkoutAddonSelectedIds.delete(id);
            event.currentTarget.closest(".kwa-addon-row")?.classList.toggle("is-selected", event.currentTarget.checked);
            checkoutQuote = null;
            updateBookingAddonSummary(container);
            popup.onKwaRefreshPrice?.();
        }));
        container.querySelector(".kwa-addon-more")?.addEventListener("click", async () => {
            if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return; checkoutAddonsExpanded = !checkoutAddonsExpanded;
            await renderBookingAddons(popup, Promise.resolve({data}));
        });
        updateBookingAddonSummary(container);
    } catch (error) {
        console.warn("Booking add-ons unavailable", error);
        container.hidden = true;
        container.innerHTML = "";
    }
}

async function showExistingGoldPopup(base, addonsTask) {
    checkoutMembershipEnabled = false;
    checkoutMembershipTemplate = null;
    localStorage.removeItem(MEMBERSHIP_INTENT_KEY);
    const popup = document.getElementById("bookingConfirmPopup");
    let card = "";
    const renderCard = window.KwikkwashAuth.renderBookingMembershipCard;
    if (typeof renderCard === "function") {
        try {
            const response = await window.KwikkwashAuth.authFetch("/membership/active");
            const data = await response.json();
            if (response.ok && JSON.stringify(data).includes(JSON.stringify(base.membership_assignment_id))) card = renderCard(data);
        } catch (error) { console.warn("Membership details unavailable", error); }
        if (!card) card = renderCard({card:{assignment_id:base.membership_assignment_id,name:base.membership_name,status:"active",benefits:"Exclusive Gold benefits"}});
    }
    popup.innerHTML = `<div class="confirm-box kwa-enhance-box"><div class="confirm-header" style="display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:4px;padding:.6rem"><button type="button" aria-label="Go back" onclick="backFromBookingReview()" style="width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:var(--bg-dark);cursor:pointer;font-size:1.1rem"><i class="fas fa-arrow-left"></i></button><h3>Enhance Your Booking</h3><span aria-hidden="true"></span></div><div class="confirm-body">${card}${renderBookingCoinsChoice(base)}<div id="kwaBookingAddons"></div></div><div class="confirm-buttons kwa-enhance-actions">${kwaEnhancePriceSlot()}<button type="button" class="confirm-btn confirm" id="kwaContinueMember">Continue to Booking</button></div></div>`;
    popup.classList.add("show");
    await renderBookingAddons(popup, addonsTask);
    bindBookingCoinsChoice(popup);
    kwaBindPricePreview(popup, base);
    popup.querySelector("#kwaContinueMember").addEventListener("click", async event => {
        if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
        const button = event.currentTarget;
        button.disabled = true;
        try { await showBookingConfirmPopup("confirm"); }
        finally { button.disabled = false; }
    });
}

async function showCoinsOnlyBookingPopup(base, addonsTask) {
    const popup = document.getElementById("bookingConfirmPopup");
    popup.innerHTML = `<div class="confirm-box kwa-enhance-box"><div class="confirm-header" style="display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:4px;padding:.6rem"><button type="button" aria-label="Go back" onclick="backFromBookingReview()" style="width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:var(--bg-dark);cursor:pointer"><i class="fas fa-arrow-left"></i></button><h3 style="font-size:1.05rem">Enhance Your Booking</h3><span></span></div><div class="confirm-body">${renderBookingCoinsChoice(base)}<div id="kwaBookingAddons"></div></div><div class="confirm-buttons kwa-enhance-actions">${kwaEnhancePriceSlot()}<button type="button" class="confirm-btn confirm" id="kwaContinueCoins">Continue to Booking</button></div></div>`;
    popup.classList.add("show");
    await renderBookingAddons(popup, addonsTask);
    bindBookingCoinsChoice(popup);
    kwaBindPricePreview(popup, base);
    popup.querySelector("#kwaContinueCoins").addEventListener("click", async event => {
        if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
        const button = event.currentTarget; button.disabled = true;
        checkoutMembershipEnabled = false; checkoutQuote = null;
        try { await showBookingConfirmPopup("confirm"); } finally { button.disabled = false; }
    });
}
function renderBookingCoinsChoice(base) {
    const discount = Number(base?.coin_discount ?? NaN);
    return `<label style="display:flex;align-items:center;gap:.65rem;min-height:44px;padding:.4rem .65rem;margin:.35rem 0;border:1px solid rgba(212,175,55,.28);border-radius:10px;cursor:pointer"><input type="checkbox" id="kwaUseCoins" ${checkoutUseCoins ? "checked" : ""} style="width:19px;height:19px;flex-shrink:0;accent-color:#e8b944"><span style="flex:1;font-size:.85rem;font-weight:600">Use my Kwikk Coins<small id="kwaCoinsNote" style="display:block;font-size:.72rem;font-weight:400;opacity:.75">${checkoutUseCoins ? "Apply eligible coins" : "Save coins for later"}</small></span><strong id="kwaCoinsEstimate" data-known="${checkoutUseCoins && Number.isFinite(discount) && discount >= 0 ? "yes" : "no"}" style="color:#e8b944;font-size:.85rem;text-decoration:${checkoutUseCoins ? "none" : "line-through"};opacity:${checkoutUseCoins ? "1" : ".5"}" title="Current quote estimate">${checkoutUseCoins ? (Number.isFinite(discount) && discount >= 0 ? "\u20B9" + discount.toLocaleString("en-IN") : "…") : "Off"}</strong></label>`;
}
function bindBookingCoinsChoice(popup) {
    const input = popup.querySelector("#kwaUseCoins");
    input?.addEventListener("change", () => {
        if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) { input.checked = checkoutUseCoins; return; }
        checkoutUseCoins = input.checked; checkoutQuote = null;
        popup.querySelector("#kwaCoinsNote").textContent = checkoutUseCoins ? "Apply eligible coins" : "Save coins for later";
        const estimate = popup.querySelector("#kwaCoinsEstimate"); if (estimate) { estimate.style.textDecoration = checkoutUseCoins ? "none" : "line-through"; estimate.style.opacity = checkoutUseCoins ? "1" : ".5"; estimate.textContent = checkoutUseCoins ? "…" : "Off"; }
        popup.onKwaRefreshPrice?.();
    });
}
async function showEnhanceBookingPopup(base, addonsTask) {
    const plan = checkoutMembershipTemplate;
    const popup = document.getElementById("bookingConfirmPopup");
    const gold = await fetchCheckoutQuote(true, false).catch(() => null);
    if (!base || Number(base.membership_price || 0) > 0) { showToast("Could not verify your final bill. Please try again."); return; }
    const fee = Number(gold?.membership_price || 0);
    const canAdd = Boolean(gold && fee > 0 && Math.abs(fee - Number(plan.price)) < 0.01);
    const saving = Number(gold?.membership_discount || 0);
    const days = Number(plan.validity_days || 0);
    const value = Number(plan.discount_value ?? plan.discount_percent ?? plan.discount_amount ?? 0);
    const percent = String(plan.discount_type || "").toLowerCase().includes("percent") || plan.discount_percent != null;
    const benefit = value > 0 ? `${percent ? value + "%" : "&#8377;" + value} OFF on ALL SERVICES` : "Exclusive savings on ALL SERVICES";
    popup.innerHTML = `<div class="confirm-box kwa-enhance-box"><div class="confirm-header" style="display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:4px;padding:.6rem"><button type="button" aria-label="Go back" onclick="backFromBookingReview()" style="width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:var(--bg-dark);cursor:pointer;font-size:1.1rem"><i class="fas fa-arrow-left"></i></button><h3>Enhance Your Booking</h3><span aria-hidden="true"></span></div>
        <div class="confirm-body">
            <label class="kwa-gold-offer ${canAdd ? "" : "is-unavailable"}">
                <input type="checkbox" id="kwaChooseGold" ${canAdd ? "" : "disabled"}>
                <span class="kwa-gold-offer-promise">Pay Once. Save Every Time.</span>
                <span class="kwa-gold-offer-main"><small><i class="fas fa-crown"></i> KWIKKWASH GOLD</small><strong>${value > 0 ? (percent ? value + "%" : "₹" + value) + " OFF" : "Exclusive benefits"}</strong><span>On every eligible booking</span></span>
                <span class="kwa-gold-offer-value"><b>₹${Number(plan.price || 0).toLocaleString("en-IN")}</b><small>One-time fee${days > 0 ? ` · ${days} days` : ""}</small><span class="kwa-gold-offer-check"><span class="kwa-addon-add">+ Add Gold</span><span class="kwa-addon-added">✓ Added</span></span></span>
                ${canAdd && saving > 0 ? `<span class="kwa-gold-offer-saving" data-kwa-gold-saving><i class="fas fa-check-circle"></i> Initial Gold quote: ₹${saving.toLocaleString("en-IN")} savings</span>` : ""}
                ${!canAdd ? '<span class="kwa-gold-offer-saving">Gold pricing is currently unavailable.</span>' : ""}
            </label>
            ${renderBookingCoinsChoice(base)}<div id="kwaBookingAddons"></div>
        </div><div class="confirm-buttons kwa-enhance-actions">${kwaEnhancePriceSlot()}<button type="button" class="confirm-btn confirm" id="kwaContinueGold">Continue to Booking</button></div></div>`;
    popup.classList.add("show");
    await renderBookingAddons(popup, addonsTask);
    bindBookingCoinsChoice(popup);
    kwaBindPricePreview(popup, base);
    const choose = popup.querySelector("#kwaChooseGold");
    choose?.addEventListener("change", () => {
        if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) { choose.checked = checkoutMembershipEnabled; return; }
        popup.onKwaRefreshPrice?.();
    });
    popup.querySelector("#kwaContinueGold").addEventListener("click", async event => {
        if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
        const button = event.currentTarget;
        button.disabled = true;
        checkoutMembershipEnabled = Boolean(canAdd && choose?.checked);
        checkoutQuote = null;
        try { await showBookingConfirmPopup("confirm"); }
        finally { button.disabled = false; }
    });

}

function isBookingMembershipQuoteValid(pricing, membershipEnabled = checkoutMembershipEnabled) { if (!pricing || !/^[a-f0-9]{64}$/.test(String(pricing.quote_revision||"")) || !Array.isArray(pricing.services) || pricing.services.length!==selectedServices.length || pricing.services.some((s,i)=>Number(s.id)!==selectedServices[i]?.id) || normalizeVehicleType(pricing.vehicle_category)!==selectedServices[0]?.vehicle_category) return false; if (!pricing || checkoutQuoteCoinChoices.get(pricing) !== checkoutUseCoins) return false; const addons = Array.isArray(pricing.addons) ? pricing.addons : []; const ids = addons.map(item => String(item.addon_id)); if (ids.length !== checkoutAddonSelectedIds.size || new Set(ids).size !== ids.length || ids.some(id => !checkoutAddonSelectedIds.has(id))) return false; const prices = addons.map(item => Number(item.price ?? NaN)); const addonTotal = Number(pricing.addons_total ?? (addons.length ? NaN : 0)); if (prices.some(price => !Number.isFinite(price) || price < 0) || !Number.isFinite(addonTotal) || addonTotal < 0 || Math.abs(prices.reduce((sum,price)=>sum+price,0)-addonTotal) >= 0.01) return false;
    if (!pricing || pricing.payable_total == null || pricing.payable_total === "" || !Number.isFinite(Number(pricing.payable_total)) || Number(pricing.payable_total) < 0) return false;
    const fee = Number(pricing.membership_price ?? 0);
    if (!Number.isFinite(fee) || fee < 0) return false;
    if (!membershipEnabled) return fee === 0;
    const expectedFee = Number(checkoutMembershipTemplate?.price);
    return Boolean(checkoutMembershipTemplate?.template_id && Number.isFinite(expectedFee) && expectedFee > 0 && Math.abs(fee - expectedFee) < 0.01);
}

async function showBookingConfirmPopupInternal(stage) {
    // Strong vibration when popup opens
    if (navigator.vibrate) {
        navigator.vibrate([200, 80, 200]);
    }
    
    // Get all details
    const phone = document.getElementById("userPhone").value.trim();
    const address = getBookingAddressValue();
    
    // Validate basic info first
    if (!/^[6-9]\d{9}$/.test(phone)) {
        showToast("Please enter a valid 10-digit mobile number");
        return;
    }

    if (!address || address.length < 10) {
        showToast("Please enter your complete address");
        return;
    }

    const identity = await ensureBookingCustomer(phone, stage !== "confirm");
    if (!identity) return;

    
    // Calculate total units for service time estimate
    const totalUnits = selectedServices.reduce((sum, s) => sum + (s.units || 0), 0);
    const estimatedHours = totalUnits ? (totalUnits * 10 / 60).toFixed(1) : "1.5";
    
    // Get slot info
    const slotText = window.__selectedSlot ? 
        `${window.__selectedSlot.start_time} - ${window.__selectedSlot.end_time}` : 
        "Flexible Timing";
    
    checkoutQuote = null;
    let pricing;
    try {
        if (stage !== "confirm") { const addonsTask = loadBookingAddons().then(data => ({data}), error => ({error})); const [, base] = await Promise.all([loadCheckoutMembershipChoice(), fetchCheckoutQuote(false, false)]); if (Number(base.membership_price ?? 0) !== 0) throw new Error("Could not verify membership pricing"); if (base.membership_assignment_id && base.membership_is_new === false) return await showExistingGoldPopup(base, addonsTask); if (checkoutMembershipTemplate) return await showEnhanceBookingPopup(base, addonsTask); checkoutMembershipEnabled = false; return await showCoinsOnlyBookingPopup(base, addonsTask); } else { pricing = await fetchCheckoutQuote(checkoutMembershipEnabled, false); } if (!isBookingMembershipQuoteValid(pricing)) throw new Error("Membership pricing could not be verified. Please review again."); checkoutQuote = pricing;
    } catch (error) {
        console.error("Checkout quote failed:", error);
        showToast(error.message || "Could not calculate your final bill");
        return;
    }
    
    // Get service names
    const serviceNames = selectedServices.map(s => s.display_name || s.code.replace(/_/g, ' ')).join(', ');
    
    // Create popup
    const popup = document.getElementById('bookingConfirmPopup');
    popup.innerHTML = `
        <div class="confirm-box">
            <div class="confirm-header" style="display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:4px;padding:.6rem"><button type="button" aria-label="Go back" onclick="backFromBookingReview()" style="width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:var(--bg-dark);cursor:pointer;font-size:1.1rem"><i class="fas fa-arrow-left"></i></button><h3 style="font-size:1.05rem;line-height:1.3">Confirm Booking</h3><span aria-hidden="true"></span></div>
            <div class="confirm-body">
                <div class="confirm-detail-row">
                    <span class="confirm-label"><i class="fas fa-tools"></i> Services:</span>
                    <span class="confirm-value">${escapeBookingMarkup(serviceNames)}</span>
                </div>
                <div class="confirm-detail-row">
                    <span class="confirm-label"><i class="fas fa-car"></i> Vehicle:</span>
                    <span class="confirm-value">${escapeBookingMarkup(pricing.vehicle_category || formatVehicleTypeLabel(currentVehicleType))}</span>
                </div>
                <div class="confirm-detail-row">
                    <span class="confirm-label"><i class="fas fa-clock"></i> Arrival Window:</span>
                    <span class="confirm-value">${escapeBookingMarkup(slotText)}</span>
                </div>
                <div class="confirm-detail-row">
                    <span class="confirm-label"><i class="fas fa-hourglass-half"></i> Est. Service Time:</span>
                    <span class="confirm-value">~${estimatedHours} hours</span>
                </div>
                ${kwaPriceSummaryMarkup(pricing)}
                ${pricing.welcome_coin_bonus > 0 ? `
                <div class="confirm-wallet-note confirm-welcome-note">
                    <i class="fas fa-gift"></i> ${Number(pricing.welcome_coin_bonus).toFixed(2)} welcome coins will be added after this booking and kept for your next visit.
                </div>
                ` : ""}
                ${pricing.wallet_coins_used > 0 ? `
                <div class="confirm-wallet-note">
                    All usable coins have been applied. Balance after booking: ${Number(pricing.wallet_balance_after).toFixed(2)} coins.
                </div>
                ` : ""}
                <div class="confirm-note">
                    <i class="fas fa-info-circle"></i>
                    <span>Team will arrive anytime within the selected arrival window. Actual service time may vary based on vehicle condition.</span>
                </div>
            </div>
            <div class="confirm-buttons">
                <button class="confirm-btn confirm" onclick="proceedToBooking()">
                    <i class="fas fa-check"></i> Secure booking
                </button>
            </div>
        </div>
    `;
    
    popup.classList.add('show');
}

async function backFromBookingReview() {
    if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
    const popup = document.getElementById("bookingConfirmPopup");
    const hadMembership = Boolean(checkoutQuote?.membership_assignment_id); checkoutQuote = null;
    if (popup.querySelector(".kwa-enhance-box")) {
        closeConfirmPopup();
        return;
    }
    const buttons = popup.querySelectorAll("button");
    buttons.forEach(button => button.disabled = true);
    try { await showBookingConfirmPopup("enhance"); }
    finally { buttons.forEach(button => button.disabled = false); }
}

function closeConfirmPopup() {
    document.getElementById('bookingConfirmPopup').classList.remove('show');
}

function proceedToBooking() { if (navigator.onLine === false) { showToast("You are offline. Reconnect to confirm your booking."); return; }
    if (kwaBookingReviewInProgress || kwaBookingSubmissionInProgress) return;
    if (!checkoutQuote) {
        closeConfirmPopup();
        showToast("Please review your final bill again.");
        return;
    }
    closeConfirmPopup();
    
    // Strong vibration before submitting
    if (navigator.vibrate) {
        navigator.vibrate([200, 80, 200]);
    }
    
    // Call the actual submit function
    submitBooking();
}


async function downloadPopup() {
    const popup = document.getElementById('successPopup');
    if (!popup) return;

    try {
        const canvas = await loadBookingCaptureLibrary().then(render => render(popup.querySelector(".kw-proof") || popup, {
            scale: 2,
            backgroundColor: '#141414'
        }));
        const link = document.createElement('a');
        link.download = 'kwikkwash-booking.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
    } catch (error) {
        console.error("Screenshot error:", error);
        alert("Could not take screenshot. Please try again.");
    }
}

/* ===== KWIKKWASH BOOKING SUBMISSION LOCK ===== */
let kwaBookingSubmissionInProgress = false;
async function submitBooking() { if (navigator.onLine === false) { showToast("Internet disconnected. Please reconnect and review your booking."); return; }
    if (kwaBookingSubmissionInProgress) return;
    kwaBookingSubmissionInProgress = true;
    try {
        await submitBookingInternal();
    } finally {
        kwaBookingSubmissionInProgress = false;
    }
}

async function submitBookingInternal() { const reviewedQuote = checkoutQuote; const reviewedMembership = checkoutMembershipEnabled; const reviewedTemplate = checkoutMembershipTemplate?.template_id;
    console.log("submitBooking triggered");
    
    const phone = document.getElementById("userPhone").value.trim();
    const address = getBookingAddressValue();
    const instructions = document.getElementById("userInstructions").value.trim();

    const btn = document.getElementById("confirmBookingBtn");
    if (btn.disabled) return;

    // Validation already done in popup, but double-check
    if (!/^[6-9]\d{9}$/.test(phone)) {
        showToast("Please enter a valid 10-digit mobile number");
        return;
    }

    if (!address || address.length < 10) {
        showToast("Please enter your complete address");
        return;
    }

    const identity = await ensureBookingCustomer(phone);
    if (!identity) return; syncBookingAddonEligibility(); if (checkoutQuote !== reviewedQuote || checkoutMembershipEnabled !== reviewedMembership || checkoutMembershipTemplate?.template_id !== reviewedTemplate || !isBookingMembershipQuoteValid(checkoutQuote)) { checkoutQuote = null; showToast("Please review your final bill again."); return; }


    const dropdown = document.getElementById("cityDropdown");
    const otherInput = document.getElementById("otherCityInput");
    let city = dropdown.value === "Other" ? otherInput.value.trim() : dropdown.value;

    if (!window.__selectedSlot && dropdown.value !== "Other") {
        showToast("Please select a time slot");
        return;
    }

    if (selectedServices.length === 0) {
        showToast("No services selected");
        return;
    }

    const serviceCodes = selectedServices.map(s => s.code).join(",");
    const totalUnits = selectedServices.reduce((sum, s) => sum + (s.units || 0), 0);
    
    // Calculate amounts
    const { subtotal, gst, discount, total } = getPricingBreakdown();

    const payload = {
        booking_id: "BKG" + Date.now(),
        customer_name: window.KwikkwashAuth?.getUser?.()?.name || phone,
        phone: phone,
        city: city,
        partner_code: selectedServices[0]?.partner_code || "",
        service_code: serviceCodes,
        service_ids: selectedServices.map(service => service.id),
        vehicle_category: selectedServices[0]?.vehicle_category || "",
        quote_revision: checkoutQuote?.quote_revision,
booking_date: (() => {
    const d = new Date();
    if (window.__selectedSlot?.day === "tomorrow") {
        d.setDate(d.getDate() + 1);
    }
    return d.toLocaleDateString("en-CA");
})(),
        assigned_employee_code: "",
        status: "pending",
        slot: window.__selectedSlot?.slot_name || "No Slot",
        service_units: totalUnits,
        payment_status: "",
        payment_mode: "",
        customer_remark: `${getFormattedTimestamp()} | ${instructions || "No instructions"}`,
        employee_remark: "",
        address: address,
        // Use confirmed map coordinates if available, otherwise use geolocation.
        lat: selectedMapLat || userLocation?.lat || null,
        lng: selectedMapLng || userLocation?.lng || null,
        applied_coupon: checkoutQuote?.offer_code || "",
        coupon_used: checkoutQuote?.offer_discount || discount,
        amount: subtotal.toFixed(2),
        gst_amount: gst.toFixed(2),
        total_amount: Number(checkoutQuote?.payable_total ?? total).toFixed(2),
        membership_template_id: checkoutMembershipEnabled ? checkoutMembershipTemplate?.template_id : null,
        use_coins: checkoutUseCoins,
        addon_ids: Array.from(checkoutAddonSelectedIds),
        referral_code: window.KwikkwashAuth?.getPendingReferralCode?.() || ""
    };

    try {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

        const res = await window.KwikkwashAuth.authFetch("/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            if(res.status===409 || res.status===422) { resetCheckoutQuote(); closeConfirmPopup(); }
            showToast(typeof data.detail === "string" ? data.detail : (data.message || "Booking failed"));
            throw new Error("Booking failed");
        }

        payload.booking_id = data.booking_id || payload.booking_id;
        if (payload.referral_code) window.KwikkwashAuth?.clearPendingReferralCode?.();
        await window.KwikkwashAuth.loadMe().catch(() => null);
        if (data.pricing?.membership_is_new) {
            localStorage.removeItem(MEMBERSHIP_INTENT_KEY);
            checkoutMembershipTemplate = null;
            checkoutMembershipEnabled = false;
            checkoutMembershipInitialized = false;
        }

        hideUserForm();
        
        const isOtherCity = dropdown.value === "Other";
        showSuccessPopup(payload.booking_id, isOtherCity, data.pricing || checkoutQuote);

        window.__selectedMapAddress = null;
        window.__selectedMapAddressRaw = null;
        window.__selectedMapCoords = null;
        resetCheckoutQuote();

        // Reset selections
        window.__selectedSlot = null;
        window.__slotData = null;
        selectedServices = [];
        resetBookingAddons();
        selectedMapLat = null;
        selectedMapLng = null;

        document.querySelectorAll('.service-checkbox-input').forEach(cb => {
            cb.checked = false;
        });
        document.querySelectorAll('.service-card').forEach(card => {
            card.classList.remove('selected');
        });

        updateTotal();
        updateServiceCount();

    } catch (error) {
        console.error("Booking error:", error);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Review Booking';
    }
}

function showSuccessPopup(bookingId, isOtherCity, pricing = null) {
    const popup = document.createElement('div');
    popup.className = 'success-popup';
    popup.id = 'successPopup';
    
    const total = Number(pricing?.payable_total ?? document.getElementById("total").innerText).toFixed(2);
    const slotText = window.__selectedSlot?.slot_name || "Flexible Timing";
    
    if (isOtherCity) {
        // Professional message for other city
        popup.innerHTML = `
            <div style="font-size: 60px; color: #F6C84C; margin-bottom: 1rem;">
                <i class="fas fa-info-circle"></i>
            </div>

            <h3 style="color: #F6C84C;">Thank You!</h3>

            <p style="color:#ccc; margin-top:10px; line-height:1.6;">
                We truly appreciate your interest in Kwikkwash ProClean services.<br>
                We are actively expanding and will be launching our services in your area very soon.
            </p>

            <button onclick="closeSuccessPopup()" class="popup-btn">
                OK
            </button>
        `;
    } else {
        return kwBookingReceipt(bookingId,slotText,total,pricing);
    }
    document.body.appendChild(popup);
}

function kwBookingReceipt(bookingId,slotText,total,pricing){
    const auth=window.KwikkwashAuth;
    const card=document.createElement("dialog");
    card.className="kw-receipt";
    card.id="successPopup";
    card.setAttribute("aria-labelledby","kwReceiptTitle");
    const used=Number(pricing?.wallet_coins_used||0);
    card.innerHTML=`
      <div class="kw-proof">
        <header><span class="kw-check" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 12l5 5L20 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
        <div><small>KWIKKWASH</small><h3 id="kwReceiptTitle" tabindex="-1">Booking confirmed</h3></div>
        <button type="button" class="kw-exit" aria-label="Close confirmation" data-html2canvas-ignore>&times;</button></header>
        <div class="kw-ticket">
          <div><span>Booking ID</span><b>${escapeBookingMarkup(bookingId)}</b></div>
          <div><span>Arrival window</span><b>${escapeBookingMarkup(slotText)}</b></div>
          ${used>0?`<div><span>Kwikk Coins used</span><b>${used.toFixed(2)}</b></div>`:""}
          <div class="kw-pay"><span>Payable amount</span><b>₹${escapeBookingMarkup(total)}</b></div>
        </div>
        <p>The team can arrive anytime in this window. Service duration may vary.</p>
      </div>
      <section class="kw-ask" aria-live="polite" hidden></section>
      <footer data-html2canvas-ignore>
        <button type="button" class="kw-save"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Save receipt</button>
        <button type="button" class="kw-done">Done</button>
      </footer>`;
    const ask=card.querySelector(".kw-ask"),done=card.querySelector(".kw-done");
    let offered=false;
    const exit=()=>{
        if(offered)auth.laterAlerts();
        offered=false;
        closeSuccessPopup();
    };
    card.querySelector(".kw-exit").onclick=exit;
    done.onclick=exit;
    card.querySelector(".kw-save").onclick=capturePopup;
    card.addEventListener("cancel",e=>{e.preventDefault();exit();});
    document.body.appendChild(card);
    if(typeof card.showModal==="function")card.showModal();
    else card.setAttribute("open","");
    card.querySelector("h3").focus({preventScroll:true});
    if(!auth?.bookingAlertEligible?.())return;
    const bell=`<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 6 2.5 6 2.5 7.5h-17C3.5 16 6 16 6 10ZM10 20q2 3 4 0M12 2v2M3 5 1.5 8M21 5l1.5 3"/></svg>`;
    function offer(retry=false){
        if(!card.isConnected)return;
        offered=!retry;
        ask.hidden=false;
        done.textContent=retry?"Done":"Not now";
        ask.innerHTML=`<div class="kw-benefit"><span>${bell}</span><div><h4>${retry?"Alerts not confirmed":"Get booking updates"}</h4>
          <p>${retry?"Your booking is safe. Check your connection or try later in Account.":"See service and billing updates without reopening Kwikkwash."}</p></div></div>
          <button type="button" class="kw-optin">${retry?"Retry notifications":"Turn on notifications"}</button>
          <small>May also include wallet updates, membership news and offers. Turn off anytime in Account.</small>`;
        const enable=ask.querySelector("button");
        enable.onclick=async()=>{
            if(enable.disabled)return;
            offered=false;
            enable.disabled=true;enable.textContent="Setting up…";done.textContent="Done";
            const result=await auth.enableNotifications("booking");
            if(!card.isConnected)return;
            if(result.mode==="error"){offer(true);return;}
            const on=result.mode==="enabled";
            ask.classList.toggle("kw-on",on);
            ask.innerHTML=on?"<h4>Notifications are on</h4><p>Manage them anytime in Account.</p>":
                result.mode==="blocked"?"<h4>Booking saved</h4><p>Notifications are blocked. Find help in Account.</p>":
                "<h4>Notifications are off</h4><p>You can turn them on later in Account.</p>";
            if(document.activeElement===document.body||document.activeElement===card)done.focus({preventScroll:true});
        };
    }
    // Never delay the receipt, or insert a button under a customer's moving finger.
    let interacted=false;
    for(const event of ["pointerdown","keydown","touchstart","wheel"])card.addEventListener(event,()=>{interacted=true;},{once:true,passive:true});
    const started=performance.now();
    auth.getNotificationStatus().then(result=>{
        if(!card.isConnected||interacted||document.hidden||performance.now()-started>1800||
            result.mode!=="off"||!auth.bookingAlertEligible())return;
        offer();
        auth.alertEvent("booking","shown");
    }).catch(()=>{});
}

function closeSuccessPopup() {
    const popup = document.getElementById("successPopup");
    if (!popup) return;
    if(popup.open && typeof popup.close==="function")popup.close();
    popup.remove();
    clearSelectedServices();
    clearTransientBookingUi();
    const nextBtn = document.getElementById("nextBtn");
    if (nextBtn) nextBtn.style.display = "none";
    checkoutMembershipTemplate = null;
    checkoutMembershipEnabled = false;
    checkoutMembershipInitialized = false;
    checkoutMembershipCity = "";
    window.scrollToBooking?.();
}

function openTermsPopup() {
    const popup = document.getElementById('terms-popup');
    if (popup) {
        popup.classList.add('show');
    }
}

function closeTermsPopup() {
    const popup = document.getElementById('terms-popup');
    if (popup) {
        popup.classList.remove('show');
    }
}

document.addEventListener('click', function(e) {
    const termsPopup = document.getElementById('terms-popup');
    if (termsPopup && termsPopup.classList.contains('show')) {
        if (e.target === termsPopup) {
            closeTermsPopup();
        }
    }
    
    const mapPopup = document.getElementById('mapPopup');
    if (mapPopup && mapPopup.classList.contains('show')) {
        if (e.target === mapPopup) {
            closeMapPopup();
        }
    }
    
    const confirmPopup = document.getElementById('bookingConfirmPopup');
    if (confirmPopup && confirmPopup.classList.contains('show')) {
        if (e.target === confirmPopup) {
            closeConfirmPopup();
        }
    }

    const rangePopup = document.getElementById('rangeConfirmPopup');
    if (rangePopup && rangePopup.classList.contains('show')) {
        if (e.target === rangePopup) {
            closeRangeConfirmPopup();
        }
    }
});

async function init() {
    await fetchAllPartners();
    availableCities = await fetchCities();

    const dropdown = document.getElementById("cityDropdown");
    const vehicleDropdown = document.getElementById("vehicleTypeDropdown");
    const otherInput = document.getElementById("otherCityInput");
    const popupCitySelect = document.getElementById("locationPopupCitySelect");

    dropdown.innerHTML = availableCities.map(c => `<option value="${escapeBookingMarkup(c)}">${escapeBookingMarkup(c)}</option>`).join("");
    dropdown.innerHTML += `<option value="Other">Other City</option>`;
    renderPageCityFoldMenu();
    populateVehicleTypeOptions([], "");
    if (popupCitySelect) {
        popupCitySelect.innerHTML = `<option value="">Select city</option>` +
            availableCities.map(city => `<option value="${escapeBookingMarkup(city)}">${escapeBookingMarkup(city)}</option>`).join("") +
            `<option value="Other">Other City</option>`;
        renderPopupCityFoldMenu();
        updateLocationPopupFlowState();
    }
    otherInput.placeholder = "Enter your city name";
    moveCitySelectorToTopBar();
    revealAppAfterLocationReady();

    const authUser = await window.KwikkwashAuth?.whenReady?.();
    if (authUser?.preferred_city && authUser?.preferred_vehicle_type) {
        const savedProfileCity = availableCities.find(
            city => city.toLowerCase() === String(authUser.preferred_city).toLowerCase()
        );
        if (savedProfileCity) {
            localStorage.setItem(SAVED_CITY_KEY, savedProfileCity);
            localStorage.setItem(SAVED_VEHICLE_TYPE_KEY, normalizeVehicleType(authUser.preferred_vehicle_type));
        }
    } else if (authUser && getSavedConfirmedCity() && getSavedVehicleType()) {
        scheduleProfilePreferenceSave();
    }

    await resolveInitialLocationFlow();

    dropdown.addEventListener("change", async function(e) {
        updatePageCityFoldSelection();
        if (e.target.value === "Other") {
            saveConfirmedCity("");
            saveVehicleType("");
            populateVehicleTypeOptions([], "");
            syncVehicleTypeSelection("");
            prepareOtherCitySelection(otherInput.value.trim());
        } else {
            setOtherCityMode(false);
            saveConfirmedCity(e.target.value);
            await loadServicesForCity(e.target.value);
            clearTransientBookingUi();
        }
    });

    otherInput.addEventListener("input", function() {
        const city = otherInput.value.trim();
        clearTimeout(typingTimer);

        if (!city) {
            prepareOtherCitySelection();
            return;
        }

        if (city.length < 3) {
            return;
        }

        typingTimer = setTimeout(async () => {
            await applyOtherCityResolution(city, { loadDefaultOnNoMatch: true });
        }, 1500);
    });

    if (vehicleDropdown) {
        vehicleDropdown.addEventListener("change", function(e) {
            syncVehicleTypeSelection(e.target.value);
            if (currentVehicleType) {
                renderServicesWithPremiumTransition(window.__currentCityServices || []);
            } else {
                if (serviceMenuTransitionTimer) {
                    clearTimeout(serviceMenuTransitionTimer);
                    serviceMenuTransitionTimer = null;
                }
                showVehicleTypePrompt();
                clearTransientBookingUi();
            }
        });
    }

    document.getElementById("nextBtn").addEventListener("click", handleNextClick);
    document.getElementById("confirmMapLocation").addEventListener("click", confirmMapLocation);

    updateServiceCount();

    const slotsSection = document.getElementById("slotsSection");
    if (slotsSection) slotsSection.style.display = "none";

    const nextBtn = document.getElementById("nextBtn");
    if (nextBtn) {
        nextBtn.style.display = "none";
    }
}
function initFooterAccordions() {
    const sections = Array.from(document.querySelectorAll(".about-toggle, .faq-toggle"));
    if (!sections.length) return;

    sections.forEach(section => {
        const summary = section.querySelector(":scope > summary");
        if (!summary) return;

        if (section.open) {
            section.classList.add("is-open");
            summary.setAttribute("aria-expanded", "true");
        } else {
            summary.setAttribute("aria-expanded", "false");
        }

        summary.addEventListener("click", (event) => {
            event.preventDefault();

            const shouldOpen = !section.classList.contains("is-open");
            sections.forEach(other => {
                const otherSummary = other.querySelector(":scope > summary");
                const openState = (other === section) ? shouldOpen : false;

                other.classList.toggle("is-open", openState);
                if (openState) {
                    other.setAttribute("open", "");
                } else {
                    other.removeAttribute("open");
                }

                if (otherSummary) {
                    otherSummary.setAttribute("aria-expanded", openState ? "true" : "false");
                }
            });
        });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initPopupCityFoldMenu();
    initPopupServiceFoldMenu();
    initPageFoldMenus();
    init();
    initFooterAccordions();
});

window.addEventListener("kwikkwash:profile-updated", () => {
    renderSavedAddressSuggestions();
});

window.scrollToBooking = function() {
    document.getElementById('booking-form').scrollIntoView({ 
        behavior: "smooth", 
        block: "start" 
    });
};

window.openTermsPopup = openTermsPopup;
window.closeTermsPopup = closeTermsPopup;
window.selectSlot = selectSlot;
window.closeSuccessPopup = closeSuccessPopup;
window.downloadPopup = downloadPopup;
window.capturePopup = capturePopup;
window.hideUserForm = hideUserForm;
window.editSlot = editSlot;
window.showInfoModal = showInfoModal;
window.closeInfoModal = closeInfoModal;
window.showSlotFullPopup = showSlotFullPopup;
window.openMapPopup = openMapPopup;
window.closeMapPopup = closeMapPopup;
window.initMap = initMap;
window.confirmMapLocation = confirmMapLocation;
window.showBookingConfirmPopup = showBookingConfirmPopup;
window.closeConfirmPopup = closeConfirmPopup;
window.closeRangeConfirmPopup = closeRangeConfirmPopup;
window.proceedToBooking = proceedToBooking;
window.reverseGeocodeLocation = reverseGeocodeLocation;








/* Visibility-aware decorative animations */
function setupKwikkwashAnimationVisibility() {
    const scrollRoot = document.documentElement;
    let scrollIdleTimer = null;
    const onScroll = () => {
        if (!scrollRoot.classList.contains("kwa-scroll-active")) {
            scrollRoot.classList.add("kwa-scroll-active");
        }
        clearTimeout(scrollIdleTimer);
        scrollIdleTimer = setTimeout(() => {
            scrollRoot.classList.remove("kwa-scroll-active");
        }, 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const intro = document.querySelector(".booking-intro"); let introStarted = false; const startIntro = () => { if (!intro || introStarted || document.hidden) return; const rect = intro.getBoundingClientRect(); if (rect.height <= 0 || rect.bottom <= 0 || rect.top >= window.innerHeight) return; introStarted = true; if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)) return; const key = "kwikkwash_intro_last_played"; const now = Date.now(); const interval = 7 * 24 * 60 * 60 * 1000; const template = intro.querySelector(".kwa-intro-template"); if (!template?.content?.firstElementChild) return; try { const last = Number(localStorage.getItem(key) || 0); if (last > 0 && now >= last && now - last < interval) return; localStorage.setItem(key, String(now)); } catch (error) { return; } const fx = template.content.firstElementChild.cloneNode(true); fx.addEventListener("animationend", event => { if (event.target !== fx || event.animationName !== "kwaIntroLifetime") return; fx.remove(); intro.classList.remove("kwa-intro-playing"); }); intro.classList.add("kwa-intro-playing"); template.before(fx); };
    const sync = () => { document.documentElement.classList.toggle("kwa-page-hidden", document.hidden); if (!document.hidden) startIntro(); };
    document.addEventListener("visibilitychange", sync);
    sync();
    if (intro && "IntersectionObserver" in window) {
        const observer = new IntersectionObserver(entries => {
            const entry = entries[0];
            intro.classList.toggle("kwa-offscreen", !entry.isIntersecting || entry.intersectionRect.height <= 0); if (entry.isIntersecting) startIntro();
        });
        observer.observe(intro);
    }
}
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupKwikkwashAnimationVisibility, { once: true });
} else {
    setupKwikkwashAnimationVisibility();
}

/* ===== KWIKKWASH NETWORK STATUS ===== */
window.addEventListener("offline", () => showToast("You are offline. Check your internet connection."));
window.addEventListener("online", () => showToast("Connection restored. You can continue."));
document.addEventListener("DOMContentLoaded", () => { if (navigator.onLine === false) showToast("You are offline. Please reconnect."); });
