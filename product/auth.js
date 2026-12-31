(function () {
    "use strict";

    const API_ROOT = "https://app4.vbo.co.in/kwikkwash/customer";
    const ACCESS_KEY = "kwikkwash_customer_access";
    const REFRESH_KEY = "kwikkwash_customer_refresh";
    const PROMPT_KEY = "kwikkwash_auth_prompt_dismissed_until";
    const PROMPT_DELAY_MS = 3500;
    const PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
    const BOOKING_BATCH_SIZE = 2;
    const MEMBERSHIP_INTENT_KEY = "kwikkwash_membership_intent";
    const REFERRAL_CODE_KEY = "kwikkwash_referral_code";
    const IS_HOME_PAGE = document.body?.dataset.kwaPage === "home";
    const PRODUCT_URL = IS_HOME_PAGE ? "product/" : "./";
    const GOOGLE_MAPS_API_KEY = "AIzaSyB82gWcx0dAeta4yTi7ZjmNjAa-CgC1aI0";
    const AVATAR_PRESETS = {
        crown: "Crown",
        classic: "Aarav",
        driver: "Meera",
        spark: "Kabir",
        royal: "Tara",
        happy: "Rohan",
    };

    const state = {
        accessToken: localStorage.getItem(ACCESS_KEY) || "",
        refreshToken: localStorage.getItem(REFRESH_KEY) || "",
        user: null,
        challenge: null,
        authType: "phone",
        bookingResolver: null,
        refreshing: null,
        homePromptActive: false,
        homeOfferHandled: false,
        compactAuth: false,
        otpSubmitting: false,
        deletionFlow: null,
        deletionSubmitting: false,
        isNewCustomer: false,
        otpRequesting: false,
        autoOtpTimer: null,
        referralClaimCode: "",
        notification: { mode: "unknown", message: "Checking this device..." },
    };

    function captureReferralCode() {
        const code = new URLSearchParams(window.location.search).get("ref");
        if (!code || !/^[A-Za-z0-9_-]{6,20}$/.test(code)) return;
        localStorage.setItem(REFERRAL_CODE_KEY, code.toUpperCase());
        state.referralClaimCode = "";
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("ref");
        window.history.replaceState({}, document.title, cleanUrl.href);
    }

    async function claimPendingReferral() {
        const code = localStorage.getItem(REFERRAL_CODE_KEY);
        if (!code || !state.user) return null;
        if (state.referralClaimCode === code) return { claimed: true, already_claimed: true };
        try {
            const response = await authFetch("/referral/claim", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ referral_code: code }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Referral could not be linked"));
            state.referralClaimCode = code;
            if (!data.already_claimed && typeof window.showToast === "function") {
                window.showToast("Referral saved for your next booking. Coins unlock after service completion.");
            }
            return data;
        } catch (error) {
            if (/own referral|already linked|not found|invalid referral/i.test(error.message || "")) {
                localStorage.removeItem(REFERRAL_CODE_KEY);
                state.referralClaimCode = "";
            }
            return null;
        }
    }
    let resolveReady;
    const ready = new Promise(resolve => { resolveReady = resolve; });

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function avatarContent(user = state.user) {
        if (user?.avatar_type === "upload" && /^\/kwikkwash\/customer\/avatars\/[0-9a-f]{32}\.(jpg|png|webp)$/.test(user.avatar_url || "")) {
            return `<img src="${escapeHtml(new URL(user.avatar_url, API_ROOT).href)}" alt="">`;
        }
        if (user?.avatar_type === "preset" && user.avatar_value === "crown") {
            return `<i class="fas fa-crown kwa-default-crown" aria-hidden="true"></i>`;
        }
        if (user?.avatar_type === "preset" && AVATAR_PRESETS[user.avatar_value]) {
            return `<span class="kwa-preset-avatar kwa-preset-${escapeHtml(user.avatar_value)}" aria-hidden="true"></span>`;
        }
        return `<i class="fas fa-crown kwa-default-crown" aria-hidden="true"></i>`;
    }

    function apiMessage(data, fallback) {
        if (typeof data?.detail === "string") return data.detail;
        if (Array.isArray(data?.detail)) {
            const issue = data.detail.find(item => typeof item?.msg === "string");
            if (issue) return issue.msg.replace(/^Value error,\s*/i, "");
        }
        if (typeof data?.message === "string") return data.message;
        return fallback;
    }

    function friendlyAuthError(error, fallback = "Verification service is temporarily unavailable. Please try again shortly.") {
        const message = String(error?.message || "").trim();
        if (/wallet|balance|billing|quota|expired/i.test(message)) return fallback;
        if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
            return fallback;
        }
        return message || fallback;
    }

    function storeTokens(data) {
        if (data?.access_token) {
            state.accessToken = data.access_token;
            localStorage.setItem(ACCESS_KEY, data.access_token);
        }
        if (data?.refresh_token) {
            state.refreshToken = data.refresh_token;
            localStorage.setItem(REFRESH_KEY, data.refresh_token);
        }
    }

    function clearTokens() {
        state.accessToken = "";
        state.refreshToken = "";
        state.user = null;
        state.isNewCustomer = false;
        localStorage.removeItem(ACCESS_KEY);
        localStorage.removeItem(REFRESH_KEY);
    }

    async function refreshSession() {
        if (!state.refreshToken) return false;
        if (state.refreshing) return state.refreshing;
        state.refreshing = (async () => {
            try {
                const response = await fetch(`${API_ROOT}/refresh`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ refresh_token: state.refreshToken }),
                });
                const data = await response.json().catch(() => ({}));
                if (response.status === 401 || response.status === 403) { clearTokens(); return false; } if (!response.ok || !data.access_token) throw new Error("Session refresh temporarily unavailable");
                storeTokens(data);
                return true;
            } catch (error) { throw error; } finally {
                state.refreshing = null;
            }
        })();
        return state.refreshing;
    }

    async function authFetch(path, options = {}, retry = true) {
        const targetUrl = new URL(path.startsWith("http") ? path : `${API_ROOT}${path}`);
        if (targetUrl.protocol !== "https:" || targetUrl.origin !== new URL(API_ROOT).origin || targetUrl.username || targetUrl.password) throw new Error("Untrusted API destination blocked");
        const headers = new Headers(options.headers || {});
        if (state.accessToken) headers.set("Authorization", `Bearer ${state.accessToken}`);
        const method = String(options.method || "GET").toUpperCase();
        const safeRequest = method === "GET" || method === "HEAD" || (method === "POST" && path === "/checkout/quote");
        const controller = safeRequest && !options.signal && typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
        let response;
        try {
            response = await fetch(targetUrl.href, { ...options, headers, ...(controller ? { signal: controller.signal } : {}) });
        } catch (error) {
            if (controller?.signal.aborted) throw new Error("Connection timed out. Please try again.");
            if (navigator.onLine === false) throw new Error("You are offline. Check your internet connection.");
            throw error;
        } finally {
            clearTimeout(timer);
        }
        if (response.status === 401 && retry && state.refreshToken && await refreshSession()) {
            return authFetch(path, options, false);
        }
        return response;
    }

    function pushSupported() {
        return window.isSecureContext
            && "serviceWorker" in navigator
            && "PushManager" in window
            && "Notification" in window;
    }

    function vapidKeyBytes(value) {
        const padding = "=".repeat((4 - value.length % 4) % 4);
        const decoded = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
        return Uint8Array.from(decoded, character => character.charCodeAt(0));
    }

    function siteBaseUrl() {
        const manifest = document.querySelector('link[rel="manifest"]');
        return new URL("./", manifest?.href || document.baseURI);
    }

    async function notificationRegistration() {
        const base = siteBaseUrl();
        const registration = await navigator.serviceWorker.register(
            new URL("service-worker.js", base).href,
            { scope: base.pathname }
        );
        const ready = await navigator.serviceWorker.ready;
        return ready.scope === registration.scope ? ready : registration;
    }

    // Device-level preference. Never store account IDs or subscription details here.
    const alertPrefKey = "kw.alert-choice.v1";
    let alertPref, busyAlerts = false, alertEpoch = 0;
    function readAlertChoice() {
        try { return JSON.parse(localStorage.getItem(alertPrefKey) || "null") || alertPref || {}; }
        catch { return alertPref || {}; }
    }
    function rememberAlertChoice(choice) {
        const skips = choice==="later" ? (Number(readAlertChoice().skips)||0)+1 : 0;
        alertPref={choice,skips,until:Date.now()+(skips>1?30:7)*86400000};
        try { localStorage.setItem(alertPrefKey,JSON.stringify(alertPref)); } catch {}
    }
    function alertEvent(source,step) {
        // Optional first-party listener only. No identity, booking or endpoint in events.
        window.dispatchEvent(new CustomEvent("kwikkwash:alert-step",{detail:{source,step}}));
    }
    function bookingAlertEligible(){
        const p=readAlertChoice();
        return !!state.user && pushSupported() && Notification.permission==="default" &&
            !["off","declined","on"].includes(p.choice) && !(p.until>Date.now()) && !(p.skips>=3);
    }
    function laterAlerts() {
        const p=readAlertChoice();
        if(!p.choice || (p.choice==="later" && !(p.until>Date.now())))rememberAlertChoice("later");
        alertEvent("booking","later");
    }
    function boundedAlert(promise) {
        let timer;
        return Promise.race([promise,new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(new Error("Alerts timed out")),12000);
        })]).finally(()=>clearTimeout(timer));
    }
    function notificationMarkup() {
        if(!pushSupported())return "";
        return `<section class="kwa-notification-card" id="kwaNotificationCard" aria-live="polite">
          <span class="kwa-notification-icon" aria-hidden="true"><svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 6 2.5 6 2.5 7.5h-17C3.5 16 6 16 6 10ZM10 20q2 3 4 0M12 2v2M3 5 1.5 8M21 5l1.5 3"/></svg></span>
          <span class="kwa-notification-copy"><strong>Notifications</strong>
          <small id="kwaNotificationStatus">Checking this device…</small></span>
          <button id="kwaNotificationToggle" type="button" disabled>Checking…</button>
          <p>Optional booking, billing, wallet and membership updates. May include offers. Turn off here anytime.</p>
        </section>`;
    }
    function setNotificationUi(mode,message){
        state.notification={mode,message};
        const card=document.getElementById("kwaNotificationCard");
        if(card){
            card.dataset.state=mode;
            card.querySelector("small").textContent=message;
            const b=card.querySelector("button");
            b.disabled=["loading","unsupported","disabled"].includes(mode);
            b.textContent=({enabled:"Turn off",blocked:"How to allow",loading:"Please wait",disabled:"Unavailable",
                unsupported:"Unavailable",error:"Retry",check_error:"Check again",off:"Turn on"})[mode]||"Turn on";
        }
        return state.notification;
    }
    async function inspectNotificationState() {
        if(busyAlerts)return setNotificationUi("loading","Updating this device…");
        const id=++alertEpoch;
        const render=(mode,msg)=>id===alertEpoch?setNotificationUi(mode,msg):state.notification;
        if(!state.user||!pushSupported())return render("unsupported","Unavailable on this device");
        if(Notification.permission==="denied")return render("blocked","Blocked in browser settings");
        render("loading","Checking this device…");
        try {
            const r=await authFetch("/notifications/config");
            if(!r.ok)throw Error();
            const config=await r.json();
            if(!config.enabled||!config.public_key)return render("disabled","Currently unavailable");
            if(Notification.permission!=="granted")return render("off","Follow your booking on this device");
            const reg=await boundedAlert(notificationRegistration());
            const sub=await boundedAlert(reg.pushManager.getSubscription());
            if(!sub)return render("off","Off on this device");
            const status=await boundedAlert(authFetch("/notifications/push/status",{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({endpoint:sub.endpoint})
            }));
            if(!status.ok)throw Error();
            const data=await status.json();
            if(typeof data.enabled!=="boolean")throw Error();
            return data.enabled?render("enabled","On for this device"):render("off","Off on this device");
        }catch{return render("check_error","Could not check this device.");}
    }
    async function enableNotifications(source="account"){
        if(busyAlerts)return state.notification;
        if(!state.user||!pushSupported())return setNotificationUi("unsupported","Unavailable on this device");
        if(Notification.permission==="denied")return setNotificationUi("blocked","Blocked in browser settings");
        const account=state.user.user_id;
        busyAlerts=true; ++alertEpoch;
        setNotificationUi("loading","Setting up alerts…");
        let step="permission";
        try{
            // Keep requestPermission synchronous with the customer's explicit tap.
            const answer=Notification.permission==="granted"?"granted":Notification.requestPermission();
            alertEvent(source,"tap");
            const permission=await answer;
            if(permission!=="granted"){
                const denied=permission==="denied";
                rememberAlertChoice(denied?"declined":"later");
                alertEvent(source,denied?"blocked":"dismissed");
                return setNotificationUi(denied?"blocked":"off",denied?"Blocked in browser settings":"Notifications are off. You can turn them on later.");
            }
            alertEvent(source,"granted");
            step="configuration";
            const r=await authFetch("/notifications/config");
            const cfg=await r.json();
            if(!r.ok||!cfg.enabled||!cfg.public_key)throw Error();
            step="subscription";
            const reg=await boundedAlert(notificationRegistration());
            const sub=await boundedAlert(reg.pushManager.getSubscription())||await boundedAlert(reg.pushManager.subscribe({
                userVisibleOnly:true,applicationServerKey:vapidKeyBytes(cfg.public_key)
            }));
            step="save";
            if(!state.user||state.user.user_id!==account)throw Error();
            const response=await boundedAlert(authFetch("/notifications/push/subscribe",{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(sub.toJSON())
            }));
            if(!response.ok||(await response.json()).enabled!==true)throw Error();
            rememberAlertChoice("on");
            alertEvent(source,"saved");
            return setNotificationUi("enabled","On for this device");
        }catch{
            alertEvent(source,step+"_failed");
            if(Notification.permission==="denied")return setNotificationUi("blocked","Blocked in browser settings");
            return setNotificationUi("error","Couldn’t confirm alerts. Check your connection and retry.");
        }finally{busyAlerts=false;}
    }
    async function disableNotifications(){
        if(busyAlerts||!state.user||!pushSupported())return state.notification;
        ++alertEpoch;busyAlerts=true;
        setNotificationUi("loading","Turning off alerts…");
        try{
            const reg=await boundedAlert(notificationRegistration());
            const sub=await boundedAlert(reg.pushManager.getSubscription());
            if(sub){
                const r=await boundedAlert(authFetch("/notifications/push/unsubscribe",{
                    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({endpoint:sub.endpoint})
                }));
                if(!r.ok||(await r.json()).enabled!==false)throw Error();
                await boundedAlert(sub.unsubscribe()).catch(()=>null);
            }
            rememberAlertChoice("off");
            alertEvent("account","turned_off");
            return setNotificationUi("off","Off on this device");
        }catch{return setNotificationUi("check_error","Couldn’t confirm the change.");}
        finally{busyAlerts=false;}
    }
    function toggleNotifications(){
        const mode=state.notification.mode;
        if(mode==="blocked" && pushSupported() && Notification.permission==="denied"){
            const ios=/iPhone|iPad|iPod/.test(navigator.userAgent);
            return setNotificationUi("blocked",ios?"Open Settings → Notifications → Kwikkwash. Then return here.":"Open your browser’s site settings for kwikkwash.com → Notifications. Change permission, then return here.");
        }
        if(mode==="enabled")return disableNotifications();
        if(["off","error"].includes(mode))return enableNotifications("account");
        return inspectNotificationState();
    }

    async function loadMe() {
        try {
            if (!state.accessToken && !(await refreshSession())) { state.user = null; updateAccountButton(); return null; }
            const response = await authFetch("/me");
            const data = await response.json().catch(() => ({}));
            if (response.status === 401) { clearTokens(); updateAccountButton(); syncBookingFields(); return null; }
            if (!response.ok || !data.customer) throw new Error("Profile temporarily unavailable");
            state.user = data.customer;
            updateAccountButton();
            syncBookingFields();
            await claimPendingReferral();
            return state.user;
        } catch (error) {
            console.warn("Profile verification temporarily unavailable");
            updateAccountButton();
            return null;
        }
    }

    function injectUi() {
        if (document.getElementById("kwaAccountButton")) return;
        document.body.insertAdjacentHTML("beforeend", `
            <button id="kwaAccountButton" class="kwa-account-button" type="button" aria-label="Open account menu" aria-expanded="false">
                <span class="kwa-account-icon"><i class="fas ${IS_HOME_PAGE ? "fa-bars" : "fa-user"}"></i></span><span class="kwa-account-label">${IS_HOME_PAGE ? "Menu" : "Sign in"}</span>
            </button>
            <div id="kwaDrawerBackdrop" class="kwa-drawer-backdrop"></div>
            <aside id="kwaAccountDrawer" class="kwa-account-drawer" aria-label="Kwikkwash menu" aria-hidden="true">
                <div class="kwa-drawer-topbar">
                    <span>Kwikkwash</span>
                    <button id="kwaDrawerClose" type="button" aria-label="Close account panel"><i class="fas fa-xmark"></i><span>Close</span></button>
                </div>
                <div id="kwaDrawerBody"></div>
            </aside>
            <div id="kwaModal" class="kwa-modal" role="dialog" aria-modal="true" aria-labelledby="kwaModalTitle">
                <div class="kwa-modal-card">
                    <button id="kwaModalClose" class="kwa-modal-close" type="button" aria-label="Close">&times;</button>
                    <div id="kwaModalBody"></div>
                </div>
            </div>
            <div id="kwaCropper" class="kwa-cropper" role="dialog" aria-modal="true" aria-labelledby="kwaCropTitle">
                <div class="kwa-cropper-card">
                    <div class="kwa-cropper-heading"><div><small>PROFILE PICTURE</small><h2 id="kwaCropTitle">Crop your photo</h2></div><button id="kwaCropCancelTop" type="button" aria-label="Cancel crop">&times;</button></div>
                    <div class="kwa-crop-stage"><canvas id="kwaCropCanvas" width="300" height="300"></canvas><span class="kwa-crop-ring"></span></div>
                    <label class="kwa-crop-zoom" for="kwaCropZoom"><i class="fas fa-image"></i><input id="kwaCropZoom" type="range" min="1" max="3" step="0.01" value="1"><i class="fas fa-image"></i></label>
                    <p>Drag to position your photo.</p>
                    <div class="kwa-crop-actions"><button id="kwaCropCancel" type="button">Cancel</button><button id="kwaCropApply" type="button"><i class="fas fa-check"></i> Use photo</button></div>
                </div>
            </div>
        `);
        if (!IS_HOME_PAGE) {
            const accountSlot = document.getElementById("kwaProductAccountSlot");
            const accountButton = document.getElementById("kwaAccountButton");
            if (accountSlot && accountButton) accountSlot.appendChild(accountButton);
        }
        document.getElementById("kwaAccountButton").addEventListener("click", () => {
            if (document.getElementById("kwaAccountDrawer").classList.contains("is-open")) closeDrawer(true);
            else if (state.user) renderAccount();
            else renderGuestMenu();
        });
        document.getElementById("kwaDrawerClose").addEventListener("click", () => closeDrawer(true));
        document.getElementById("kwaDrawerBackdrop").addEventListener("click", () => closeDrawer(true));
        document.getElementById("kwaModalClose").addEventListener("click", closeModal);
        document.getElementById("kwaModal").addEventListener("click", event => {
            if (event.target.id === "kwaModal") closeModal();
        });
        document.addEventListener("keydown", event => {
            if (event.key !== "Escape" || document.querySelector("dialog.kw-receipt[open]")) return;
            if (document.getElementById("kwaCropper")?.classList.contains("is-open")) document.getElementById("kwaCropCancelTop")?.click();
            else if (document.getElementById("kwaModal")?.classList.contains("is-open")) closeModal();
            else closeDrawer(true);
        });
    }

    function drawerBody() {
        return document.getElementById("kwaDrawerBody");
    }

    function openDrawer({ preserveBookingFlow = false } = {}) {
        closeModal(false, preserveBookingFlow);
        document.getElementById("kwaAccountDrawer")?.classList.add("is-open");
        document.getElementById("kwaDrawerBackdrop")?.classList.add("is-open");
        document.getElementById("kwaAccountDrawer")?.setAttribute("aria-hidden", "false");
        document.getElementById("kwaAccountButton")?.setAttribute("aria-expanded", "true");
        document.body.classList.add("kwa-drawer-open");
    }

    function closeDrawer(cancelBookingFlow = false) {
        const drawer = document.getElementById("kwaAccountDrawer");
        if (drawer?.contains(document.activeElement)) {
            document.getElementById("kwaAccountButton")?.focus({ preventScroll: true });
        }
        drawer?.classList.remove("is-open");
        document.getElementById("kwaDrawerBackdrop")?.classList.remove("is-open");
        drawer?.setAttribute("aria-hidden", "true");
        document.getElementById("kwaAccountButton")?.setAttribute("aria-expanded", "false");
        document.body.classList.remove("kwa-drawer-open");
        if (cancelBookingFlow && state.bookingResolver && !(state.user?.phone_verified && state.user?.name)) {
            state.bookingResolver(null);
            state.bookingResolver = null;
        }
    }

    function renderGuestMenu() {
        drawerBody().innerHTML = `
            <div class="kwa-menu-guest">
                <span class="kwa-menu-mark"><i class="fas fa-sparkles"></i></span>
                <h2>Welcome</h2>
                <p>Sign in securely with a one-time code.</p>
                <button id="kwaMenuSignin" class="kwa-primary-button" type="button">Sign in / Sign up</button>
            </div>
            <nav class="kwa-menu-links" aria-label="Quick links">
                <a href="${PRODUCT_URL}"><i class="fas fa-calendar-check"></i><span><strong>Book a service</strong><small>Car and home cleaning</small></span><i class="fas fa-chevron-right"></i></a>
                <a href="https://vbo.co.in/kwikkwash/teamlogin/"><i class="fas fa-briefcase"></i><span><strong>Corporate login</strong><small>Team access</small></span><i class="fas fa-chevron-right"></i></a>
            </nav>
        `;
        document.getElementById("kwaMenuSignin").addEventListener("click", () => {
            closeDrawer();
            renderIdentifier({ forcePhone: true, compact: true });
            openModal();
        });
        openDrawer();
    }

    function updateAccountButton() {
        const button = document.getElementById("kwaAccountButton");
        if (!button) return;
        const label = button.querySelector(".kwa-account-label");
        const icon = button.querySelector(".kwa-account-icon");
        if (state.user) {
            label.textContent = state.user.name?.split(" ")[0] || "My account";
            icon.innerHTML = avatarContent();
            button.classList.add("is-signed-in");
        } else {
            label.textContent = IS_HOME_PAGE ? "Menu" : "Sign in";
            icon.innerHTML = `<i class="fas ${IS_HOME_PAGE ? "fa-bars" : "fa-user"}"></i>`;
            button.classList.remove("is-signed-in");
        }
    }

    function syncAuthViewport() {
        const modal = document.getElementById("kwaModal");
        if (!modal) return;
        const viewport = window.visualViewport;
        const useVisual = viewport && Math.abs(viewport.scale - 1) < .05;
        modal.style.setProperty("--kwa-auth-vh", (useVisual ? viewport.height : window.innerHeight) + "px");
        modal.style.setProperty("--kwa-auth-top", (useVisual ? viewport.offsetTop : 0) + "px");
    }
    function openModal() {
        closeDrawer();
        syncAuthViewport();
        window.addEventListener("resize", syncAuthViewport);
        window.visualViewport?.addEventListener("resize", syncAuthViewport);
        window.visualViewport?.addEventListener("scroll", syncAuthViewport);
        document.getElementById("kwaModal")?.classList.add("is-open");
        document.body.classList.add("kwa-modal-open");
    }

    function closeModal(triggerOffer = true, preserveBookingFlow = false) {
        const showOfferAfterClose = triggerOffer && IS_HOME_PAGE && state.homePromptActive;
        cancelIdentifierFlow();
        state.homePromptActive = false;
        document.getElementById("kwaModal")?.classList.remove("is-open");
        document.getElementById("kwaModal")?.classList.remove("is-compact-auth");
        document.getElementById("kwaModal")?.classList.remove("is-otp-auth");
        document.body.classList.remove("kwa-modal-open");
        window.removeEventListener("resize", syncAuthViewport);
        window.visualViewport?.removeEventListener("resize", syncAuthViewport);
        window.visualViewport?.removeEventListener("scroll", syncAuthViewport);
        if (!preserveBookingFlow && state.bookingResolver && !(state.user?.phone_verified && state.user?.name)) {
            state.bookingResolver(null);
            state.bookingResolver = null;
        }
        if (showOfferAfterClose) setTimeout(showHomeOfferIfEligible, 250);
    }

    function showHomeOffer() {
        if (!IS_HOME_PAGE || state.homeOfferHandled) return;
        const shown = window.KwikkwashPromo?.show(state.user?.user_id || "guest");
        state.homeOfferHandled = shown !== false;
    }

    async function showHomeOfferIfEligible() {
        if (!IS_HOME_PAGE || state.homeOfferHandled) return;
        if (!state.user) return showHomeOffer();
        try {
            const response = await authFetch("/booking-eligibility");
            const data = await response.json().catch(() => ({}));
            if (response.ok && data.eligible) showHomeOffer();
        } catch (error) { /* signed-in customers only see confirmed eligible offers */ }
    }

    function openHomeVerification() {
        if (!IS_HOME_PAGE || state.user) return;
        state.homePromptActive = true;
        renderIdentifier({ forcePhone: true, compact: true });
        document.getElementById("kwaModal")?.classList.add("is-compact-auth");
        openModal();
    }

    function showPrompt() {
        if (state.user) return;
        const dismissedUntil = Number(localStorage.getItem(PROMPT_KEY) || 0);
        if (dismissedUntil > Date.now()) return;
        document.getElementById("kwaSigninPrompt")?.classList.add("is-visible");
    }

    function hidePrompt() {
        document.getElementById("kwaSigninPrompt")?.classList.remove("is-visible");
    }

    function dismissPrompt() {
        localStorage.setItem(PROMPT_KEY, String(Date.now() + PROMPT_DISMISS_MS));
        hidePrompt();
    }

    function modalBody() {
        return document.getElementById("kwaModalBody");
    }

    function setInlineMessage(message, type = "error") {
        const node = document.getElementById("kwaInlineMessage");
        if (!node) return;
        node.textContent = message || "";
        node.className = `kwa-inline-message ${message ? "is-visible" : ""} is-${type}`;
    }

    function setBusy(button, busy, label) {
        if (!button) return;
        if (!button.dataset.label) button.dataset.label = button.innerHTML;
        button.disabled = busy;
        button.innerHTML = busy ? `<i class="fas fa-spinner fa-spin"></i> ${escapeHtml(label || "Please wait")}` : button.dataset.label;
    }

    function currentIdentifierForm(form) {
        return Boolean(form?.isConnected && form === document.getElementById("kwaIdentifierForm") && form.dataset.closed !== "true");
    }

    function cancelIdentifierFlow() {
        clearTimeout(state.autoOtpTimer);
        const form = document.getElementById("kwaIdentifierForm");
        if (form) {
            form.dataset.closed = "true";
            form.kwaOptionsController?.abort();
        }
        state.otpRequesting = false;
    }

    function renderIdentifier(options = {}) {
        cancelIdentifierFlow();
        state.challenge = null;
        state.otpRequesting = false;
        clearTimeout(state.autoOtpTimer);
        const forcePhone = Boolean(options.forcePhone);
        const compact = Boolean(options.compact);
        state.compactAuth = compact;
        state.authType = "phone";
        document.getElementById("kwaModal")?.classList.toggle("is-compact-auth", compact);
        document.getElementById("kwaModal")?.classList.remove("is-otp-auth");
        const prefill = options.identifier || "";
        modalBody().innerHTML = `
            <div class="kwa-auth-heading ${compact ? "kwa-auth-heading-compact" : ""}">
                ${compact ? "" : `<span class="kwa-eyebrow">KWIKKWASH ACCOUNT</span>`}
                <h2 id="kwaModalTitle">${compact ? "Your mobile number" : (state.user ? "Verify another contact" : "Sign in or create account")}</h2>
                ${compact ? "" : `<p>${forcePhone ? "A verified mobile number is required to confirm a doorstep booking." : "Continue securely with a one-time verification code."}</p>`}
            </div>
            <form id="kwaIdentifierForm" class="kwa-form kwa-identifier-form">
                <div id="kwaChannelArea" class="kwa-channel-area" role="group" aria-label="Receive code via">
                    ${[["whatsapp","WhatsApp"],["sms","Text message"]].map(([key,label]) => `
                        <label class="kwa-channel is-disabled" aria-label="${label}">
                            <input type="radio" name="kwaChannel" value="${key}" disabled>
                            <span class="kwa-channel-icon">${channelIconMarkup(key)}</span>
                            <span><strong>${label}</strong><small data-kwa-channel-status>Checking…</small></span>
                        </label>`).join("")}
                </div>
                <div class="kwa-channel-feedback" id="kwaChannelFeedback" aria-live="polite">
                    <span id="kwaChannelMessage">Checking verification options…</span>
                    <button id="kwaRetryChannels" type="button" hidden>Retry</button>
                </div>
                <label for="kwaIdentifier">Mobile number</label>
                <div class="kwa-input-wrap">
                    <input id="kwaIdentifier" type="tel"
                        inputmode="numeric"
                        maxlength="10"
                        value="${escapeHtml(prefill)}"
                        pattern="[6-9][0-9]{9}"
                        placeholder="10-digit mobile number" autocomplete="tel-national" required>
                </div>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert"></p>
                <button id="kwaRetryOtp" class="kwa-primary-button kwa-retry-otp" type="button" hidden>Try sending again</button>
                <p class="kwa-privacy-note"><i class="fas fa-lock"></i> Your contact is used for account and booking communication.</p>
            </form>
        `;
        const form = document.getElementById("kwaIdentifierForm");
        const input = form.querySelector("#kwaIdentifier");
        const retryOtp = form.querySelector("#kwaRetryOtp");
        form.dataset.channelState = "loading";
        input.addEventListener("input", () => {
            if (!currentIdentifierForm(form)) return;
            input.value = input.value.replace(/\D/g, "").slice(0, 10);
            setInlineMessage("");
            retryOtp.hidden = true;
            if (input.value.length === 10 && input.checkValidity()) {
                if (form.dataset.channelState === "ready") queueAutomaticOtp();
            } else clearTimeout(state.autoOtpTimer);
        });
        form.querySelectorAll('input[name="kwaChannel"]').forEach(radio => radio.addEventListener("change", () => {
            if (!currentIdentifierForm(form) || form.dataset.channelState !== "ready") return;
            syncChannelSelection(form);
            setInlineMessage("");
            retryOtp.hidden = true;
            queueAutomaticOtp(120);
        }));
        form.querySelector("#kwaRetryChannels").addEventListener("click", () => refreshChannels(form));
        retryOtp.addEventListener("click", handleRequestOtp);
        form.addEventListener("submit", handleRequestOtp);
        refreshChannels(form);
        // Avoid opening the on-screen keyboard over an automatic landing prompt.
        if (!state.homePromptActive) setTimeout(() => {
            if (currentIdentifierForm(form) && document.getElementById("kwaModal")?.classList.contains("is-open")) input.focus();
        }, 60);
    }

    function queueAutomaticOtp(delay = 320) {
        clearTimeout(state.autoOtpTimer);
        const form = document.getElementById("kwaIdentifierForm");
        state.autoOtpTimer = setTimeout(() => {
            if (!currentIdentifierForm(form) || form.dataset.channelState !== "ready") return;
            const input = form.querySelector("#kwaIdentifier");
            const channel = form.querySelector('input[name="kwaChannel"]:checked:not(:disabled)');
            if (!input || input.value.length !== 10 || !input.checkValidity() || !channel || state.otpRequesting) return;
            handleRequestOtp();
        }, delay);
    }

    function channelIconMarkup(channel) {
        if (channel === "whatsapp") return '<svg class="kwa-channel-whatsapp" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.1-.471-.149-.67.15-.197.297-.767.966-.94 1.164-.173.199-.346.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.1-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479s1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.693.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.83 1.004 1.022-3.734-.235-.383a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.435-9.883 9.888-9.883a9.825 9.825 0 0 1 6.99 2.9 9.825 9.825 0 0 1 2.897 6.992c-.002 5.45-4.435 9.885-9.885 9.885M20.463 3.488A11.815 11.815 0 0 0 12.052 0C5.495 0 .16 5.334 .157 11.892c0 2.096.547 4.142 1.588 5.946L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.685 1.448h.005c6.557 0 11.892-5.335 11.895-11.893a11.821 11.821 0 0 0-3.484-8.413Z"/></svg>';
        return '<svg class="kwa-channel-sms" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M20.5 4.5H3.5A2 2 0 0 0 1.5 6.5v10a2 2 0 0 0 2 2H7v3.2l4.5-3.2h9a2 2 0 0 0 2-2v-10a2 2 0 0 0-2-2Z" fill="currentColor"/><circle cx="7" cy="11.5" r="1.25" fill="#181711"/><circle cx="12" cy="11.5" r="1.25" fill="#181711"/><circle cx="17" cy="11.5" r="1.25" fill="#181711"/></svg>';
    }

    function syncChannelSelection(form) {
        form.querySelectorAll(".kwa-channel").forEach(label => label.classList.toggle("is-selected", Boolean(label.querySelector("input")?.checked)));
    }

    function setChannelFeedback(form, status, message, retry = false) {
        if (!currentIdentifierForm(form)) return;
        form.dataset.channelState = status;
        const feedback = form.querySelector("#kwaChannelFeedback");
        feedback.dataset.state = status;
        form.querySelector("#kwaChannelMessage").textContent = message;
        form.querySelector("#kwaRetryChannels").hidden = !retry;
        feedback.classList.toggle("is-empty", !message && !retry);
    }

    function updateChannelCards(form, channels, pending = false, failed = false) {
        const radios = Array.from(form.querySelectorAll('input[name="kwaChannel"]'));
        const previous = radios.find(radio => radio.checked)?.value;
        const enabled = value => value === true || value === 1 || value === "true";
        for (const radio of radios) {
            const allowed = !pending && !failed && enabled(channels?.[radio.value]?.enabled);
            radio.disabled = !allowed;
            radio.checked = false;
            const label = radio.closest(".kwa-channel");
            label.classList.toggle("is-disabled", !allowed);
            label.querySelector("[data-kwa-channel-status]").textContent = pending ? "Checking…" : failed ? "Not checked" : allowed ? "Available" : "Unavailable";
        }
        const selected = radios.find(radio => radio.value === previous && !radio.disabled) || radios.find(radio => !radio.disabled);
        if (selected) selected.checked = true;
        syncChannelSelection(form);
        return Boolean(selected);
    }

    async function refreshChannels(form = document.getElementById("kwaIdentifierForm")) {
        if (!currentIdentifierForm(form)) return;
        form.kwaOptionsController?.abort();
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        form.kwaOptionsController = controller;
        const requestId = {};
        form.kwaOptionsRequest = requestId;
        clearTimeout(state.autoOtpTimer);
        setInlineMessage("");
        form.querySelector("#kwaRetryOtp").hidden = true;
        updateChannelCards(form, null, true);
        setChannelFeedback(form, "loading", "Checking verification options…");
        const timer = setTimeout(() => controller?.abort(), 12000);
        try {
            if (navigator.onLine === false) throw new Error("offline");
            const input = form.querySelector("#kwaIdentifier");
            const identifier = input?.value.trim();
            const query = input?.checkValidity() && identifier.length === 10 ? `?identifier=${encodeURIComponent(identifier)}` : "";
            const response = await fetch(`${API_ROOT}/options${query}`, controller ? {signal: controller.signal} : {});
            if (!response.ok) throw new Error("options unavailable");
            const data = await response.json();
            const source = data?.channels;
            if (!source || typeof source !== "object" || !["whatsapp","sms"].some(key => source[key] && typeof source[key] === "object")) throw new Error("invalid options");
            if (!currentIdentifierForm(form) || form.kwaOptionsRequest !== requestId) return;
            const available = updateChannelCards(form, source);
            if (!available) {
                setChannelFeedback(form, "unavailable", "Verification is temporarily unavailable.", true);
                return;
            }
            setChannelFeedback(form, "ready", "");
            if (input.value.length === 10 && input.checkValidity()) queueAutomaticOtp(100);
        } catch (error) {
            if (!currentIdentifierForm(form) || form.kwaOptionsRequest !== requestId) return;
            updateChannelCards(form, null, false, true);
            setChannelFeedback(form, "error", navigator.onLine === false ? "You’re offline. Reconnect and retry." : "Could not check verification options.", true);
        } finally {
            clearTimeout(timer);
            if (form.kwaOptionsRequest === requestId) form.kwaOptionsController = null;
        }
    }

    async function handleRequestOtp(event) {
        event?.preventDefault();
        const form = document.getElementById("kwaIdentifierForm");
        if (!currentIdentifierForm(form) || state.otpRequesting || form.dataset.channelState !== "ready") return;
        const identifierInput = form.querySelector("#kwaIdentifier");
        const identifier = identifierInput.value.trim();
        const selected = form.querySelector('input[name="kwaChannel"]:checked:not(:disabled)');
        const retry = form.querySelector("#kwaRetryOtp");
        if (!identifierInput.checkValidity() || !selected) return;
        const channel = selected.value;
        if (!["whatsapp","sms"].includes(channel)) return;
        const channelName = channel === "whatsapp" ? "WhatsApp" : "Text message";
        state.otpRequesting = true;
        clearTimeout(state.autoOtpTimer);
        retry.hidden = true;
        setInlineMessage("Sending code via " + channelName + "…", "info");
        identifierInput.disabled = true;
        form.querySelectorAll('input[name="kwaChannel"]').forEach(input => { input.disabled = true; });
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = setTimeout(() => controller?.abort(), 20000);
        let sent = false;
        try {
            if (navigator.onLine === false) throw new Error("offline");
            const response = await fetch(`${API_ROOT}/request-otp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ identifier, channel }),
                ...(controller ? {signal: controller.signal} : {}),
            });
            const data = await response.json().catch(() => ({}));
            // A closed/replaced form must never update a newly opened dialog.
            if (!currentIdentifierForm(form)) return;
            if (!response.ok) {
                const message = response.status === 429 ? "Please wait a moment before requesting another code." : response.status >= 500 ? "Could not send a code via " + channelName + ". Try again shortly." : [400,422].includes(response.status) ? "Check your mobile number and try again." : "Could not send a verification code. Try another available method or retry shortly.";
                throw new Error(message);
            }
            if (!data.challenge_id) throw new Error("We couldn’t confirm the code request. Please try again shortly.");
            sent = true;
            state.challenge = { ...data, identifier, channel };
            state.otpRequesting = false;
            renderOtp();
        } catch (error) {
            if (!currentIdentifierForm(form)) return;
            const message = navigator.onLine === false ? "You’re offline. Reconnect and try again." : error?.name === "AbortError" ? "The request took too long. If a code arrives, wait a moment before retrying." : friendlyAuthError(error, "Could not send a verification code. Please try again.");
            setInlineMessage(message);
            retry.hidden = false;
        } finally {
            clearTimeout(timer);
            if (currentIdentifierForm(form)) {
                state.otpRequesting = false;
                if (!sent) {
                    identifierInput.disabled = false;
                    form.querySelectorAll('input[name="kwaChannel"]').forEach(input => { input.disabled = input.closest(".kwa-channel")?.classList.contains("is-disabled") || false; });
                }
            }
        }
    }

    function otpDeliveryMessage(channel) {
        if (channel === "whatsapp") return "Please check WhatsApp.";
        if (channel === "email") return "Please check your email (including junk or spam folders too).";
        return "Please check your text messages.";
    }

    function setOtpVisualState(nextState, statusText) {
        const stage = document.getElementById("kwaOtpStage");
        if (!stage) return;
        stage.dataset.otpState = nextState;
        if (statusText) {
            const status = document.getElementById("kwaOtpDialStatus");
            if (status) status.textContent = statusText;
        }
    }

    function updateOtpCountdownVisual(remaining, total) {
        const stage = document.getElementById("kwaOtpStage");
        const countdown = document.getElementById("kwaOtpCountdown");
        const progress = document.getElementById("kwaOtpProgress");
        if (!stage || !countdown || !progress) return;
        const safeRemaining = Math.max(0, Number(remaining) || 0);
        const safeTotal = Math.max(1, Number(total) || 1);
        const percent = Math.max(0, Math.min(100, (safeRemaining / safeTotal) * 100));
        countdown.textContent = String(Math.ceil(safeRemaining)).padStart(2, "0");
        progress.style.strokeDashoffset = String(100 - percent);
        stage.dataset.remaining = String(safeRemaining);
        if (["countdown", "late", "expired"].includes(stage.dataset.otpState)) {
            if (safeRemaining <= 0) setOtpVisualState("expired", "READY TO RESEND");
            else if (safeRemaining <= Math.min(15, Math.ceil(safeTotal * .25))) setOtpVisualState("late", "CODE WINDOW");
            else setOtpVisualState("countdown", "SECONDS REMAINING");
        }
    }

    function otpSuccessPause() {
        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        return new Promise(resolve => setTimeout(resolve, reducedMotion ? 160 : 760));
    }

    function renderOtp() {
        const challenge = state.challenge;
        state.otpSubmitting = false;
        document.getElementById("kwaModal")?.classList.add("is-otp-auth");
        const initialCountdown = Math.max(1, Number(challenge.resend_after) || 60);
        modalBody().innerHTML = `
            <section id="kwaOtpStage" class="kwa-otp-stage" data-otp-state="countdown" data-remaining="${initialCountdown}">
                <div class="kwa-auth-heading kwa-otp-heading ${state.compactAuth ? "kwa-auth-heading-compact" : ""}">
                    <span class="kwa-eyebrow">SECURE VERIFICATION</span>
                    <h2 id="kwaModalTitle">Enter OTP</h2>
                    <p>${escapeHtml(otpDeliveryMessage(challenge.channel))}</p>
                </div>
                <div class="kwa-otp-dial" aria-hidden="true">
                    <div class="kwa-otp-segments"></div>
                    <div class="kwa-otp-ticks"></div>
                    <svg class="kwa-otp-progress" viewBox="0 0 120 120" focusable="false">
                        <circle class="kwa-otp-progress-track" cx="60" cy="60" r="52" pathLength="100"></circle>
                        <circle id="kwaOtpProgress" class="kwa-otp-progress-value" cx="60" cy="60" r="52" pathLength="100"></circle>
                    </svg>
                    <div class="kwa-otp-numerals">
                        <span style="--otp-angle:0deg">0</span><span style="--otp-angle:45deg">1</span>
                        <span style="--otp-angle:90deg">2</span><span style="--otp-angle:135deg">3</span>
                        <span style="--otp-angle:180deg">4</span><span style="--otp-angle:225deg">5</span>
                        <span style="--otp-angle:270deg">6</span><span style="--otp-angle:315deg">7</span>
                    </div>
                    <div class="kwa-otp-particles"><i></i><i></i><i></i><i></i><i></i><i></i></div>
                    <div class="kwa-otp-core">
                        <strong id="kwaOtpCountdown">${String(initialCountdown).padStart(2, "0")}</strong>
                        <svg class="kwa-otp-success-mark" viewBox="0 0 64 64" focusable="false">
                            <circle cx="32" cy="32" r="27"></circle>
                            <path d="M18 33.5 27.5 43 47 22"></path>
                        </svg>
                        <small id="kwaOtpDialStatus">SECONDS REMAINING</small>
                    </div>
                </div>
                <form id="kwaOtpForm" class="kwa-form kwa-otp-form">
                <div id="kwaOtpDestination">OTP sent to <strong dir="ltr">+91 ${escapeHtml(challenge.identifier.slice(0,5))} ${escapeHtml(challenge.identifier.slice(5))}</strong></div>
                <input id="kwaOtp" aria-describedby="kwaOtpDestination" class="kwa-otp-input" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="000000" aria-label="6-digit one-time password" required>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert" aria-live="polite"></p>
                <div class="kwa-secondary-actions">
                    <button id="kwaChangeContact" type="button">Change number</button>
                    <button id="kwaResendOtp" type="button" disabled>Resend in <span>${initialCountdown}</span>s</button>
                </div>
                </form>
            </section>
        `;
        document.getElementById("kwaOtpForm").addEventListener("submit", handleVerifyOtp);
        document.getElementById("kwaChangeContact").addEventListener("click", () => renderIdentifier({ type: state.authType, compact: state.compactAuth }));
        document.getElementById("kwaResendOtp").addEventListener("click", () => renderIdentifier({ type: state.authType, identifier: challenge.identifier.replace(/^\+91/, ""), compact: state.compactAuth }));
        const input = document.getElementById("kwaOtp");
        input.addEventListener("input", () => {
            input.value = input.value.replace(/\D/g, "").slice(0, 6);
            if (input.value.length === 6) {
                setOtpVisualState("verifying", "VERIFYING CODE");
                handleVerifyOtp();
            } else {
                setInlineMessage("");
                const remainingNow = Number(document.getElementById("kwaOtpStage")?.dataset.remaining || initialCountdown);
                setOtpVisualState(remainingNow > 0 ? "countdown" : "expired", remainingNow > 0 ? "SECONDS REMAINING" : "READY TO RESEND");
                updateOtpCountdownVisual(remainingNow, initialCountdown);
            }
        });
        let remaining = initialCountdown;
        updateOtpCountdownVisual(remaining, initialCountdown);
        const timer = setInterval(() => {
            const button = document.getElementById("kwaResendOtp");
            if (!button) return clearInterval(timer);
            remaining -= 1;
            const count = button.querySelector("span");
            if (count) count.textContent = Math.max(remaining, 0);
            updateOtpCountdownVisual(remaining, initialCountdown);
            if (remaining <= 0) {
                clearInterval(timer);
                button.disabled = false;
                button.textContent = "Resend code";
            }
        }, 1000);
        setTimeout(() => input.focus(), 60);
    }

    async function handleVerifyOtp(event) {
        event?.preventDefault();
        const input = document.getElementById("kwaOtp");
        if (!input || input.value.length !== 6 || state.otpSubmitting) return;
        state.otpSubmitting = true;
        input.disabled = true;
        setOtpVisualState("verifying", "VERIFYING CODE");
        setInlineMessage("Verifying code...", "success");
        let verified = false;
        try {
            const response = await authFetch("/verify-otp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    challenge_id: state.challenge.challenge_id,
                    identifier: state.challenge.identifier,
                    channel: state.challenge.channel,
                    otp: input.value,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Verification failed"));
            verified = true;
            storeTokens(data);
            state.user = data.customer;
            state.isNewCustomer = Boolean(data.is_new_customer);
            setOtpVisualState("success", "ACCESS GRANTED");
            setInlineMessage("Contact verified securely.", "success");
            await otpSuccessPause();
            updateAccountButton();
            syncBookingFields();
            await claimPendingReferral();
            if (IS_HOME_PAGE && state.homePromptActive) {
                state.homePromptActive = false;
                closeModal();
                await showHomeOfferIfEligible();
                return;
            }
            if (!state.user.name) renderProfileCompletion();
            else finishAuthentication();
        } catch (error) {
            setOtpVisualState("error", "CODE NOT ACCEPTED");
            setInlineMessage(friendlyAuthError(error, "Could not verify the code. Please check your connection and try again."));
            input.value = "";
            setTimeout(() => {
                if (!input.isConnected || state.otpSubmitting) return;
                const remaining = Number(document.getElementById("kwaOtpStage")?.dataset.remaining || 0);
                setOtpVisualState(remaining > 0 ? "countdown" : "expired", remaining > 0 ? "SECONDS REMAINING" : "READY TO RESEND");
            }, 900);
        } finally {
            state.otpSubmitting = false;
            if (!verified && input.isConnected) {
                input.disabled = false;
                input.focus();
            }
        }
    }

    function renderProfileCompletion({ inDrawer = true } = {}) {
        document.getElementById("kwaModal")?.classList.remove("is-otp-auth");
        const address = state.user?.addresses?.find(item => item.is_default) || {};
        const editingProfile = Boolean(state.user?.name);
        const profileContent = `
            <div class="kwa-auth-heading">
                <span class="kwa-eyebrow">${editingProfile ? "EDIT PROFILE" : "COMPLETE PROFILE"}</span>
                <h2 id="kwaModalTitle">${editingProfile ? "Your profile" : "Welcome to Kwikkwash"}</h2>
                <p>${editingProfile ? "Keep your personal details and default address up to date." : "Add your name now. Your address can be saved here or automatically after your first booking."}</p>
            </div>
            <form id="kwaProfileForm" class="kwa-form">
                <div class="kwa-avatar-editor">
                    <div id="kwaAvatarPreview" class="kwa-avatar kwa-avatar-preview">${avatarContent()}</div>
                    <div class="kwa-avatar-options">
                        <span>Choose an avatar</span>
                        <div class="kwa-avatar-presets">
                            ${Object.entries(AVATAR_PRESETS).map(([key, label]) => `
                                <button class="${(state.user?.avatar_type === "preset" && state.user.avatar_value === key) || (key === "crown" && !state.user?.avatar_type) ? "is-selected" : ""}" type="button" data-avatar-preset="${key}" aria-label="Choose ${escapeHtml(label)} avatar">${key === "crown" ? `<i class="fas fa-crown kwa-default-crown" aria-hidden="true"></i>` : `<span class="kwa-preset-avatar kwa-preset-${key}" aria-hidden="true"></span>`}</button>
                            `).join("")}
                            <label class="kwa-avatar-upload" for="kwaAvatarFile"><i class="fas fa-camera"></i><span>Photo</span></label>
                            <input id="kwaAvatarFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
                        </div>
                    </div>
                </div>
                <label for="kwaProfileName">Full name</label>
                <input id="kwaProfileName" type="text" maxlength="150" value="${escapeHtml(state.user?.name || "")}" autocomplete="name" required>
                <label for="kwaProfileAddress">Default address <small>(optional)</small></label>
                <div class="kwa-address-row">
                    <textarea id="kwaProfileAddress" rows="3" minlength="10" maxlength="1000" placeholder="Your complete address">${escapeHtml(address.address || "")}</textarea>
                    <button id="kwaDetectLocation" type="button"><i class="fas fa-location-crosshairs"></i> Detect</button>
                </div>
                <input id="kwaProfileLat" type="hidden" value="${escapeHtml(address.lat ?? "")}">
                <input id="kwaProfileLng" type="hidden" value="${escapeHtml(address.lng ?? "")}">
                <label class="kwa-consent">
                    <input id="kwaMarketingConsent" type="checkbox" ${editingProfile ? (state.user?.marketing_consent ? "checked" : "") : "checked"}>
                    <span class="kwa-consent-box" aria-hidden="true"><i class="fas fa-check"></i></span>
                    <span>Send me relevant offers and updates. I can turn this off later.</span>
                </label>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert"></p>
                <button id="kwaSaveProfile" class="kwa-primary-button" type="submit">Save and continue</button>
            </form>
        `;
        if (inDrawer) {
            drawerBody().innerHTML = `<div class="kwa-profile-editor-drawer">${profileContent}</div>`;
            closeModal(false, true);
            openDrawer({ preserveBookingFlow: true });
        } else {
            modalBody().innerHTML = profileContent;
        }
        document.querySelectorAll("[data-avatar-preset]").forEach(button => {
            button.addEventListener("click", () => saveAvatar({ preset: button.dataset.avatarPreset }, button));
        });
        document.getElementById("kwaAvatarFile").addEventListener("change", handleAvatarFile);
        document.getElementById("kwaDetectLocation").addEventListener("click", detectProfileLocation);
        document.getElementById("kwaProfileForm").addEventListener("submit", saveProfile);
    }

    function prepareAvatarImage(file) {
        return new Promise((resolve, reject) => {
            if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                reject(new Error("Choose a JPG, PNG or WebP profile picture."));
                return;
            }
            if (file.size > 10 * 1024 * 1024) {
                reject(new Error("Choose a profile picture smaller than 10 MB."));
                return;
            }
            const image = new Image();
            const objectUrl = URL.createObjectURL(file);
            image.onload = () => {
                const cropper = document.getElementById("kwaCropper");
                const canvas = document.getElementById("kwaCropCanvas");
                const zoomInput = document.getElementById("kwaCropZoom");
                const context = canvas.getContext("2d");
                const viewSize = canvas.width;
                const baseScale = Math.max(viewSize / image.naturalWidth, viewSize / image.naturalHeight);
                let zoom = 1;
                let offsetX = 0;
                let offsetY = 0;
                let dragging = false;
                let lastX = 0;
                let lastY = 0;
                let settled = false;

                const clampPosition = () => {
                    const width = image.naturalWidth * baseScale * zoom;
                    const height = image.naturalHeight * baseScale * zoom;
                    offsetX = Math.max((viewSize - width) / 2, Math.min((width - viewSize) / 2, offsetX));
                    offsetY = Math.max((viewSize - height) / 2, Math.min((height - viewSize) / 2, offsetY));
                };
                const draw = () => {
                    clampPosition();
                    const width = image.naturalWidth * baseScale * zoom;
                    const height = image.naturalHeight * baseScale * zoom;
                    context.clearRect(0, 0, viewSize, viewSize);
                    context.drawImage(image, (viewSize - width) / 2 + offsetX, (viewSize - height) / 2 + offsetY, width, height);
                };
                const finish = value => {
                    if (settled) return;
                    settled = true;
                    cropper.classList.remove("is-open");
                    URL.revokeObjectURL(objectUrl);
                    resolve(value);
                };
                const cancel = () => finish(null);

                zoomInput.value = "1";
                zoomInput.oninput = () => {
                    zoom = Number(zoomInput.value) || 1;
                    draw();
                };
                canvas.onpointerdown = event => {
                    dragging = true;
                    lastX = event.clientX;
                    lastY = event.clientY;
                    canvas.setPointerCapture(event.pointerId);
                    canvas.classList.add("is-dragging");
                };
                canvas.onpointermove = event => {
                    if (!dragging) return;
                    const scale = viewSize / canvas.getBoundingClientRect().width;
                    offsetX += (event.clientX - lastX) * scale;
                    offsetY += (event.clientY - lastY) * scale;
                    lastX = event.clientX;
                    lastY = event.clientY;
                    draw();
                };
                canvas.onpointerup = event => {
                    dragging = false;
                    canvas.classList.remove("is-dragging");
                    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
                };
                document.getElementById("kwaCropCancel").onclick = cancel;
                document.getElementById("kwaCropCancelTop").onclick = cancel;
                document.getElementById("kwaCropApply").onclick = () => {
                    try {
                        const output = document.createElement("canvas");
                        output.width = 256;
                        output.height = 256;
                        output.getContext("2d").drawImage(canvas, 0, 0, 256, 256);
                        finish(output.toDataURL("image/jpeg", 0.84));
                    } catch (error) {
                        settled = true;
                        cropper.classList.remove("is-open");
                        URL.revokeObjectURL(objectUrl);
                        reject(new Error("Profile picture could not be prepared."));
                    }
                };
                draw();
                cropper.classList.add("is-open");
            };
            image.onerror = () => {
                try {
                    URL.revokeObjectURL(objectUrl);
                } catch (error) { /* already released */ }
                reject(new Error("Profile picture could not be opened."));
            };
            image.src = objectUrl;
        });
    }

    async function handleAvatarFile(event) {
        const input = event.currentTarget;
        setInlineMessage("");
        input.disabled = true;
        try {
            const imageData = await prepareAvatarImage(input.files?.[0]);
            if (!imageData) return;
            await saveAvatar({ image_data: imageData });
        } catch (error) {
            setInlineMessage(error.message);
        } finally {
            input.disabled = false;
            input.value = "";
        }
    }

    async function saveAvatar(payload, button = null) {
        setInlineMessage("");
        setBusy(button, true, "Saving");
        try {
            const response = await authFetch("/avatar", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Profile picture could not be saved"));
            state.user = data.customer;
            const preview = document.getElementById("kwaAvatarPreview");
            if (preview) preview.innerHTML = avatarContent();
            document.querySelectorAll("[data-avatar-preset]").forEach(item => {
                item.classList.toggle("is-selected", state.user.avatar_type === "preset" && state.user.avatar_value === item.dataset.avatarPreset);
            });
            updateAccountButton();
            setInlineMessage("Profile picture saved.", "success");
        } catch (error) {
            setInlineMessage(error.message);
            throw error;
        } finally {
            setBusy(button, false);
        }
    }

    function ensureGoogleMapsForProfile() {
        if (typeof window.kwikkwashLoadGoogleMaps === "function") return window.kwikkwashLoadGoogleMaps();
        if (window.google?.maps?.Geocoder) return Promise.resolve(true);
        return new Promise(resolve => {
            const startedAt = Date.now();
            let script = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
            const finishWhenReady = () => {
                if (window.google?.maps?.Geocoder) return resolve(true);
                if (Date.now() - startedAt >= 10000) return resolve(false);
                setTimeout(finishWhenReady, 120);
            };
            if (!script) {
                script = document.createElement("script");
                script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&libraries=places,geometry&v=weekly`;
                script.async = true;
                script.defer = true;
                script.onerror = () => resolve(false);
                document.head.appendChild(script);
            }
            finishWhenReady();
        });
    }

    async function reverseGeocodeProfileLocation(lat, lng) {
        if (typeof window.reverseGeocodeLocation === "function") {
            try {
                const result = await window.reverseGeocodeLocation(lat, lng);
                if (result?.formattedAddress) return result.formattedAddress;
            } catch (error) { /* use the on-demand geocoder below */ }
        }
        if (!(await ensureGoogleMapsForProfile())) return "";
        try {
            const geocoder = new window.google.maps.Geocoder();
            const response = await geocoder.geocode({ location: { lat, lng } });
            return response.results?.[0]?.formatted_address || "";
        } catch (error) {
            return "";
        }
    }

    async function detectProfileLocation() {
        const button = document.getElementById("kwaDetectLocation");
        const addressInput = document.getElementById("kwaProfileAddress");
        const latInput = document.getElementById("kwaProfileLat");
        const lngInput = document.getElementById("kwaProfileLng");
        if (!button || button.disabled || !addressInput || !latInput || !lngInput) return;
        if (!window.isSecureContext || !navigator.geolocation) return setInlineMessage("Location detection is unavailable. Please enter your address manually.");
        const originalAddress = addressInput.value;
        setBusy(button, true, "Detecting");
        setInlineMessage("");
        let timer;
        try {
            const position = await new Promise((resolve, reject) => {
                navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
            });
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Invalid coordinates");
            const address = await Promise.race([reverseGeocodeProfileLocation(lat, lng), new Promise(resolve => { timer = setTimeout(() => resolve(""), 15000); })]).catch(() => "");
            if (!button.isConnected || !addressInput.isConnected || !latInput.isConnected || !lngInput.isConnected || addressInput.value !== originalAddress) return;
            if (address) {
                addressInput.value = address; latInput.value = lat; lngInput.value = lng;
                setInlineMessage("Address detected.", "success");
            } else {
                setInlineMessage("Location detected, but address unavailable. Please enter your full address or retry.");
                addressInput.focus();
            }
        } catch (error) {
            if (!button.isConnected) return;
            setInlineMessage(error.code === 1 ? "Location permission denied. Tap the site settings icon near the browser address bar, set Location to Allow, then tap Detect Location again. You can also enter your address manually." : error.code === 3 ? "Location detection timed out. Please retry." : "Location unavailable. Enable device location and retry.");
        } finally {
            clearTimeout(timer);
            if (button.isConnected) setBusy(button, false);
        }
    }

    async function saveProfile(event) {
        event.preventDefault();
        const button = document.getElementById("kwaSaveProfile");
        const addressInput = document.getElementById("kwaProfileAddress");
        const address = addressInput.value.trim();
        setInlineMessage("");
        if (address && address.length < 10) {
            setInlineMessage("Please provide your full address (at least 10 characters).");
            addressInput.focus();
            return;
        }
        setBusy(button, true, "Saving");
        try {
            let response = await authFetch("/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: document.getElementById("kwaProfileName").value.trim(),
                    marketing_consent: document.getElementById("kwaMarketingConsent").checked,
                }),
            });
            let data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Profile could not be saved"));
            state.user = data.customer;

            if (address) {
                const existing = state.user.addresses?.find(item => item.is_default);
                response = await authFetch(existing ? `/addresses/${existing.address_id}` : "/addresses", {
                    method: existing ? "PUT" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        label: "Home",
                        address,
                        lat: Number(document.getElementById("kwaProfileLat").value) || null,
                        lng: Number(document.getElementById("kwaProfileLng").value) || null,
                        is_default: true,
                    }),
                });
                data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(apiMessage(data, "Address could not be saved"));
            }
            await loadMe();
            if (state.user) inspectNotificationState().catch(() => null);
            state.isNewCustomer = false;
            finishAuthentication();
        } catch (error) {
            setInlineMessage(error.message);
        } finally {
            setBusy(button, false);
        }
    }

    function finishAuthentication() {
        document.getElementById("kwaModal")?.classList.remove("is-otp-auth");
        updateAccountButton();
        syncBookingFields();
        if (state.bookingResolver && state.user?.phone_verified && state.user?.name) {
            const resolve = state.bookingResolver;
            state.bookingResolver = null;
            closeModal();
            closeDrawer();
            resolve(state.user);
        } else {
            renderAccount();
        }
    }

    // KW03_BOOKING_HISTORY
    function bookingRowsMarkup(bookings, visibleCount) {
        return bookings.slice(0, visibleCount).map(booking => `
            <article><div><strong>${escapeHtml(booking.booking_id)}</strong><small>${escapeHtml(booking.booking_date || "")}</small><small>${escapeHtml(booking.service_display_name || booking.service_code || "")}</small>${booking.vehicle_category ? `<small>${escapeHtml(booking.vehicle_category)}</small>` : ""}</div><span>${escapeHtml(booking.status || "pending")}</span></article>
        `).join("");
    }

    function offerCardsMarkup(offers) {
        return offers.map(offer => {
            const value = walletValue(offer.discount_value);
            const benefit = value > 0
                ? (String(offer.discount_type || "fixed").toLowerCase() === "percent" ? `${walletNumber(value)}% OFF` : `₹${walletNumber(value)} OFF`)
                : "SPECIAL";
            return `<a class="kwa-offer" href="${PRODUCT_URL}">
                <span class="kwa-offer-icon"><i class="fas fa-gift"></i></span>
                <span class="kwa-offer-copy"><span class="kwa-offer-meta"><b>Exclusive offer</b><em>${escapeHtml(benefit)}</em></span><strong>${escapeHtml(offer.title)}</strong><p>${escapeHtml(offer.description || "Automatically applied when eligible.")}</p>${offer.code ? `<code>${escapeHtml(offer.code)}</code>` : ""}</span>
                <i class="fas fa-chevron-right"></i>
            </a>`;
        }).join("");
    }

    function walletValue(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : 0;
    }

    function walletNumber(value) {
        return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(walletValue(value));
    }

    function walletDate(value) {
        if (!value) return "Recent activity";
        const numeric = Number(value);
        const source = Number.isFinite(numeric) && numeric < 100000000000 ? numeric * 1000 : value;
        const date = new Date(source);
        if (Number.isNaN(date.getTime())) return String(value);
        return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    }

    function unwrapWalletPayload(payload, preferredKey) {
        if (!payload || typeof payload !== "object") return {};
        if (preferredKey && payload[preferredKey] && typeof payload[preferredKey] === "object") return payload[preferredKey];
        if (payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)) return payload.data;
        return payload;
    }

    async function customerWalletFetch(path) {
        const response = await authFetch(path);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(apiMessage(data, "Wallet details could not be loaded"));
            error.status = response.status;
            throw error;
        }
        return data;
    }

    async function loadWalletMembership() {
        const profileCity = String(state.user?.preferred_city || "").trim();
        const membershipPath = profileCity ? `/membership/available?city=${encodeURIComponent(profileCity)}` : "/membership/available";
        const [walletResult, membershipResult, templatesResult, transactionsResult, settingsResult, referralResult] = await Promise.allSettled([
            customerWalletFetch("/wallet"),
            customerWalletFetch("/membership/active"),
            customerWalletFetch(membershipPath),
            customerWalletFetch("/wallet/transactions?limit=3"),
            customerWalletFetch("/wallet/settings"),
            customerWalletFetch("/referral"),
        ]);
        return {
            wallet: walletResult.status === "fulfilled" ? walletResult.value : null,
            membership: membershipResult.status === "fulfilled" ? membershipResult.value : null,
            membershipTemplates: templatesResult.status === "fulfilled" ? templatesResult.value : null,
            transactions: transactionsResult.status === "fulfilled" ? transactionsResult.value : null,
            settings: settingsResult.status === "fulfilled" ? settingsResult.value : null,
            referral: referralResult.status === "fulfilled" ? referralResult.value : null,
            walletAvailable: walletResult.status === "fulfilled",
            membershipAvailable: membershipResult.status === "fulfilled" || membershipResult.reason?.status === 404,
            templatesAvailable: templatesResult.status === "fulfilled",
        };
    }

    function membershipRecord(payload) {
        if (!payload || typeof payload !== "object") return null;
        const data = payload.data && typeof payload.data === "object" ? payload.data : null;
        const list = payload.active_cards || payload.cards || payload.memberships || payload.assignments || payload.items || data?.active_cards || data?.cards || data?.memberships || data?.assignments || data?.items;
        const listed = Array.isArray(list)
            ? list.find(item => String(item?.status || "active").toLowerCase() === "active") || list[0]
            : null;
        const record = payload.membership || payload.active_membership || payload.membership_card || payload.card || payload.active_card || payload.assignment
            || data?.membership || data?.active_membership || data?.membership_card || data?.card || data?.active_card || data?.assignment
            || listed || data || payload;
        if (!record || typeof record !== "object" || Array.isArray(record)) return null;
        const nested = record.assignment || record.card || record.membership;
        const template = record.template || record.card_template || record.membership_template || nested?.template || nested?.card_template || payload.template || data?.template;
        return {
            ...(template && typeof template === "object" ? template : {}),
            ...(nested && typeof nested === "object" && !Array.isArray(nested) ? nested : {}),
            ...record,
        };
    }

    function membershipBenefit(record) {
        const raw = record.discount_value ?? record.discount_percent ?? record.discount_amount;
        const value = Number(raw);
        const type = String(record.discount_type || (record.discount_percent != null ? "percent" : "fixed")).toLowerCase();
        if (raw != null && raw !== "" && Number.isFinite(value) && value > 0) {
            return type.includes("percent") ? `${value}% OFF on all services` : `\u20B9${value.toLocaleString("en-IN")} OFF on all services`;
        }
        return "Exclusive Gold benefits";
    }

    function membershipSaleMarkup(templatesPayload) {
        const templates = Array.isArray(templatesPayload?.templates) ? templatesPayload.templates : [];
        const plan = templates[0];
        if (!plan) return "";
        const price = walletNumber(plan.price || 0);
        const validity = Number(plan.validity_days || 0);
        const benefit = membershipBenefit(plan);
        const salesLine = "Start saving from your first booking.";
        return `<article class="kwa-membership-card is-empty kwa-membership-sale">
            <div class="kwa-membership-card-top"><span><i class="fas fa-crown"></i> Gold membership</span><b>Available</b></div>
            <strong>${escapeHtml(plan.name || "Kwikkwash Gold")}</strong>
            <p>${escapeHtml(salesLine)}</p>
            <div class="kwa-membership-sale-line"><span><i class="fas fa-indian-rupee-sign"></i> ${price}</span><span><i class="fas fa-gift"></i> ${escapeHtml(benefit)}</span>${validity ? `<span><i class="fas fa-calendar"></i> ${validity} days</span>` : ""}</div>
            <button class="kwa-membership-apply" type="button" data-membership-template="${escapeHtml(plan.template_id)}">Apply on next booking <i class="fas fa-arrow-right"></i></button>
        </article>`;
    }

    function activeMembershipRecord(payload, available) {
        if (!available) return null;
        const root = membershipRecord(payload);
        if (!root) return null;
        const status = String(root.status || payload?.status || "").toLowerCase();
        if (payload?.active === false || root.active === false || ["inactive", "expired", "cancelled", "canceled"].includes(status)) return null;
        const membershipName = root.card_name || root.membership_name || root.template_name || root.card_template_name || root.plan_name || root.name || payload?.card_name || payload?.membership_name || payload?.template_name;
        const assignmentId = root.assignment_id || root.card_id || root.membership_id || root.id;
        const explicitlyActive = payload?.active === true || payload?.has_active_card === true || payload?.has_active_membership === true || root.active === true || status === "active";
        if (!membershipName && !assignmentId && !explicitlyActive) return null;
        return { root, membershipName, assignmentId };
    }

    function membershipStatistic(value, whole = false) {
        if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
        const n = Number(value);
        return Number.isFinite(n) && n >= 0 && (!whole || Number.isInteger(n)) ? n : null;
    }

    function miniGoldCardMarkup() {
        return '<span class="kwa-mini-gold-card" aria-hidden="true"><span class="kwa-mini-gold-chip"></span><b>GOLD</b><i></i></span>';
    }

    function membershipDateValue(value) {
        if (value === null || value === undefined || value === "" || typeof value === "boolean") return "";
        const numeric = Number(value);
        const source = Number.isFinite(numeric) && numeric < 100000000000 ? numeric * 1000 : value;
        const date = new Date(source);
        if (Number.isNaN(date.getTime()) || date.getFullYear() < 2000) return "";
        return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    }

    function membershipMarkup(payload, available, templatesPayload, { compact = false } = {}) {
        if (!available) return "";
        const active = activeMembershipRecord(payload, available);
        if (!active) return compact ? "" : membershipSaleMarkup(templatesPayload);
        const { root, membershipName, assignmentId } = active;
        const expiry = root.valid_until || root.valid_to || root.expires_at || root.expiry || root.expiry_date || root.end_date || payload?.valid_until || payload?.expires_at;
        const cardNumber = root.card_number || root.membership_number || assignmentId;
        const benefit = membershipBenefit(root);
        const holder = String(state.user?.name || membershipName || "Kwikkwash Member").trim();
        const memberTail = cardNumber ? String(cardNumber).replace(/[^a-zA-Z0-9]/g, "").slice(-4) : "";
        const purchasedOn = membershipDateValue(root.purchased_on ?? root.purchased_at ?? root.purchase_date ?? root.purchase_timestamp);
        // Do not label assignment/activation dates as purchases, especially for gifted cards.
        const activeSince = membershipDateValue(root.activated_at ?? root.valid_from ?? root.start_date);
        const validUntil = membershipDateValue(expiry);
        // Usage and savings must be explicitly returned by the membership service.
        // No inferred count from booking history or fabricated zero; unavailable fields are omitted.
        const stats = root.membership_stats || payload?.membership_stats || payload?.data?.membership_stats || {};
        const uses = membershipStatistic(root.usage_count ?? root.bookings_used ?? root.times_used ?? stats.usage_count ?? stats.bookings_used, true);
        const savings = membershipStatistic(root.total_savings_rupees ?? stats.total_savings_rupees);
        if (compact) return `<article class="kwa-gold-checkout-card">
            <span class="kwa-gold-checkout-mini">${miniGoldCardMarkup()}</span>
            <div><strong>Kwikkwash Gold</strong><small>${escapeHtml(holder)} · ${escapeHtml(benefit)}</small></div>
            <b><i class="fas fa-check-circle"></i> Active</b>
        </article>`;
        return `<article class="kwa-membership-card kwa-gold-member-card">
            <div class="kwa-membership-card-watermark">KW</div>
            <div class="kwa-membership-shine" aria-hidden="true"></div>
            <div class="kwa-membership-card-top"><span><i class="fas fa-crown"></i> Kwikkwash Gold</span><b><i class="fas fa-circle-check"></i> Active</b></div>
            <div class="kwa-gold-holder-row">
                <div class="kwa-membership-card-tech" aria-hidden="true"><span class="kwa-membership-chip"><i></i><i></i><i></i><i></i><i></i><i></i></span><i class="fas fa-wifi kwa-membership-contactless"></i></div>
                <div class="kwa-gold-holder"><small>CARD HOLDER</small><strong title="${escapeHtml(holder)}">${escapeHtml(holder)}</strong></div>
            </div>
            <p class="kwa-membership-benefit">${escapeHtml(benefit)}</p>
            ${uses !== null || savings !== null ? `<div class="kwa-gold-stats">
                ${uses !== null ? `<div><small>Bookings used</small><strong>${walletNumber(uses)}</strong></div>` : ""}
                ${savings !== null ? `<div><small>Total savings</small><strong>₹${walletNumber(savings)}</strong></div>` : ""}
            </div>` : ""}
            <div class="kwa-membership-card-foot kwa-gold-card-facts">
                <div><small>MEMBER</small><strong>${memberTail ? `•••• ${escapeHtml(memberTail)}` : "DIGITAL"}</strong></div>
                ${purchasedOn ? `<div><small>PURCHASED ON</small><strong>${escapeHtml(purchasedOn)}</strong></div>` : activeSince ? `<div><small>ACTIVE SINCE</small><strong>${escapeHtml(activeSince)}</strong></div>` : ""}
                <div><small>${validUntil ? "VALID UNTIL" : "STATUS"}</small><strong>${validUntil ? escapeHtml(validUntil) : "ACTIVE"}</strong></div>
            </div>
        </article>`;
    }

    function referralMarkup(referral) {
        if (!referral?.enabled || !referral?.referral_link || !referral?.referral_code) return "";
        const firstReferrer = walletNumber(referral.first_booking?.referrer_coins);
        const firstFriend = walletNumber(referral.first_booking?.referred_coins);
        const repeatReferrer = walletNumber(referral.repeat_booking?.referrer_coins);
        const repeatFriend = walletNumber(referral.repeat_booking?.referred_coins);
        const walletCap = walletNumber(referral.wallet_cap);
        const validityDays = Math.max(0, Number(referral.coin_validity_days || 0));
        const templateValues = {
            code: referral.referral_code,
            first_referrer_coins: firstReferrer,
            first_referred_coins: firstFriend,
            repeat_referrer_coins: repeatReferrer,
            repeat_referred_coins: repeatFriend,
            wallet_cap: walletCap,
            validity_days: validityDays,
        };
        const fillTemplate = (template, fallback) => String(template || fallback).replace(/\{([a-z_]+)\}/gi, (match, key) => (
            Object.prototype.hasOwnProperty.call(templateValues, key) ? templateValues[key] : match
        ));
        const heading = fillTemplate(referral.customer_heading, "Invite friends. Both earn coins.");
        const description = fillTemplate(referral.customer_description, "Your friend must open your referral link before each booking. Rewards are added only after that eligible service is completed.");
        const shareText = fillTemplate(referral.share_message, "Join Kwikkwash with my referral link. On your first completed service I earn {first_referrer_coins} coins and you earn {first_referred_coins} coins.");
        return `<details class="kwa-referral-hero">
            <div class="kwa-referral-hero-shine" aria-hidden="true"></div>
            <summary class="kwa-referral-hero-head">
                <span class="kwa-referral-hero-icon"><i class="fas fa-gift"></i></span>
                <span><small>REFER &amp; EARN</small><strong>${escapeHtml(heading)}</strong><em>First service: you +${firstReferrer} · friend +${firstFriend}</em></span>
                <i class="fas fa-chevron-down kwa-referral-chevron" aria-hidden="true"></i>
            </summary>
            <div class="kwa-referral-body">
                <p class="kwa-referral-intro">${escapeHtml(description)}</p>
                <div class="kwa-referral-reward-grid">
                    <article><span>Friend's first service</span><strong>You <b>+${firstReferrer}</b></strong><strong>Friend <b>+${firstFriend}</b></strong></article>
                    <article><span>Later referred service</span><strong>You <b>+${repeatReferrer}</b></strong><strong>Friend <b>+${repeatFriend}</b></strong></article>
                </div>
                <ol class="kwa-referral-steps">
                    <li><b>1</b><span>Share your link</span></li>
                    <li><b>2</b><span>Friend opens it, books and completes service</span></li>
                    <li><b>3</b><span>Coins reach both wallets</span></li>
                </ol>
                <div class="kwa-referral-meta"><span><i class="fas fa-wallet"></i> Wallet reward cap: ${walletCap} coins</span>${validityDays ? `<span><i class="fas fa-hourglass-half"></i> Coins valid for ${validityDays} days</span>` : ""}</div>
                <button class="kwa-referral-primary" type="button" data-referral-share data-referral-link="${escapeHtml(referral.referral_link)}" data-referral-text="${escapeHtml(shareText)}"><i class="fas fa-share-nodes"></i> Invite &amp; earn coins</button>
            </div>
        </details>`;
    }

    function walletMarkup(walletData) {
        const wallet = unwrapWalletPayload(walletData.wallet, "wallet");
        const settings = unwrapWalletPayload(walletData.settings, "settings");
        const balance = wallet.balance ?? wallet.current_balance ?? wallet.coin_balance ?? wallet.available_balance ?? 0;
        const lifetimeEarned = membershipStatistic(wallet.lifetime_earned ?? wallet.total_earned ?? wallet.earned);
        const rate = walletValue(settings.coin_to_rupee_rate ?? settings.coin_value ?? 0);
        const transactionRoot = unwrapWalletPayload(walletData.transactions, "transactions");
        const transactions = Array.isArray(walletData.transactions?.transactions)
            ? walletData.transactions.transactions
            : Array.isArray(walletData.transactions?.items)
                ? walletData.transactions.items
                : Array.isArray(walletData.transactions?.data)
                    ? walletData.transactions.data
                    : Array.isArray(transactionRoot)
                        ? transactionRoot
                        : [];
        if (!walletData.walletAvailable) {
            return `<section class="kwa-account-section kwa-wallet-section"><h3>My wallet</h3><div class="kwa-wallet-unavailable"><i class="fas fa-wallet"></i><span><strong>Wallet is temporarily unavailable</strong><small>Your account and bookings are still safe. Please try again shortly.</small></span></div></section>`;
        }
        const valueNote = rate > 0 ? `1 Kwikk Coin = ₹${walletNumber(rate)}` : "Use eligible coins at checkout";
        const transactionRows = transactions.slice(0, 3).map(transaction => {
            const type = String(transaction.type || transaction.transaction_type || transaction.kind || "").toLowerCase();
            const amount = walletValue(transaction.amount ?? transaction.coins ?? transaction.value);
            const isDebit = ["debit", "redeem", "redeemed", "spent", "deducted", "used"].some(word => type.includes(word));
            const source = String(transaction.source || "").trim();
            const sourceLabel = source && source.toLowerCase() !== "manual"
                ? source.replace(/[_-]+/g, " ").replace(/\b\w/g, character => character.toUpperCase())
                : "Wallet adjustment";
            const label = transaction.title || transaction.description || (isDebit ? "Coins used" : "Coins added");
            const date = transaction.created_at || transaction.created_on || transaction.date || transaction.timestamp;
            return `<li><span class="kwa-wallet-transaction-icon ${isDebit ? "is-debit" : ""}"><i class="fas fa-${isDebit ? "minus" : "plus"}"></i></span><span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(sourceLabel)} · ${escapeHtml(walletDate(date))}</small></span><b class="${isDebit ? "is-debit" : ""}">${isDebit ? "−" : "+"}${walletNumber(amount)}</b></li>`;
        }).join("");
        const membershipHtml = activeMembershipRecord(walletData.membership, walletData.membershipAvailable) ? "" : membershipMarkup(walletData.membership, walletData.membershipAvailable, walletData.membershipTemplates);
        return `<details class="kwa-account-section kwa-wallet-section" id="kwaWalletSection">
            <summary class="kwa-wallet-summary">
                <span class="kwa-wallet-summary-icon"><i class="fas fa-wallet"></i></span>
                <span class="kwa-wallet-summary-copy"><small>My wallet</small><strong>${walletNumber(balance)} <em>coins</em></strong></span>
                <span class="kwa-wallet-summary-action">View <i class="fas fa-chevron-down"></i></span>
            </summary>
            <div class="kwa-wallet-details">
                <div class="kwa-wallet-overview kwa-wallet-compact-overview">
                    <div class="kwa-wallet-metrics ${lifetimeEarned === null ? "is-single" : ""}">
                        <div class="kwa-wallet-metric"><span><i class="fas fa-coins"></i> Available coins</span><strong>${walletNumber(balance)}</strong></div>
                        ${lifetimeEarned !== null ? `<div class="kwa-wallet-metric kwa-wallet-earned"><span><i class="fas fa-arrow-trend-up"></i> Total earned</span><strong>${walletNumber(lifetimeEarned)}</strong></div>` : ""}
                    </div>
                    <small class="kwa-wallet-value-note">${escapeHtml(valueNote)}</small>
                </div>
                ${membershipHtml ? `<div class="kwa-wallet-membership-grid">${membershipHtml}</div>` : ""}
                <details class="kwa-wallet-activity">
                    <summary><span><i class="fas fa-clock-rotate-left"></i> Recent wallet activity</span><b>${transactions.length}<i class="fas fa-chevron-down"></i></b></summary>
                    <div class="kwa-wallet-activity-body">${transactionRows ? `<ul>${transactionRows}</ul>` : `<p class="kwa-empty">Your coin earnings and redemptions will appear here.</p>`}</div>
                </details>
            </div>
        </details>`;
    }

    async function renderAccount() {
        drawerBody().innerHTML = `<div class="kwa-account-loading"><i class="fas fa-spinner fa-spin"></i> Loading your account...</div>`;
        openDrawer();
        await loadMe();
        if (!state.user) return renderGuestMenu();
        let bookings = [];
        let offers = [];
        let walletData = { walletAvailable: false, membershipAvailable: false };
        try {
            const [bookingResponse, offerResponse] = await Promise.all([authFetch("/bookings"), authFetch("/offers")]);
            bookings = (await bookingResponse.json()).bookings || [];
            offers = (await offerResponse.json()).offers || [];
        } catch (error) { /* profile remains available */ }
        try {
            walletData = await loadWalletMembership();
        } catch (error) { /* wallet area has its own graceful fallback */ }
        const defaultAddress = state.user.addresses?.find(item => item.is_default);
        const readinessConsents = Array.isArray(state.user.service_requirement_consents)
            ? state.user.service_requirement_consents
            : [];
        const preferenceLabel = [state.user.preferred_city, state.user.preferred_vehicle_type]
            .filter(Boolean)
            .map(value => String(value).replace(/\b\w/g, character => character.toUpperCase()))
            .join(" · ");
        let visibleBookingCount = Math.min(BOOKING_BATCH_SIZE, bookings.length);
        const goldMember = activeMembershipRecord(walletData.membership, walletData.membershipAvailable);
        const profileGoldCard = goldMember ? membershipMarkup(walletData.membership, true, null) : "";
        drawerBody().innerHTML = `
            <section class="kwa-profile-block ${profileGoldCard ? "has-gold" : ""}">
                ${profileGoldCard ? `<div class="kwa-profile-badge kwa-profile-gold-header">
                    <span class="kwa-profile-badge-glow" aria-hidden="true"></span>
                    <button id="kwaToggleProfileDetails" class="kwa-profile-details-trigger" type="button" aria-controls="kwaProfileDetails" aria-expanded="false">
                        <span class="kwa-avatar kwa-profile-badge-avatar">${avatarContent()}<span class="kwa-profile-online" aria-label="Active account"></span></span>
                        <span class="kwa-profile-badge-copy">
                            <span class="kwa-eyebrow kwa-profile-gold-status"><i class="fas fa-crown"></i> GOLD MEMBER</span>
                            <span class="kwa-profile-name">${escapeHtml(state.user.name || "Your account")}</span>
                            <span class="kwa-profile-verification"><i class="fas fa-circle-check"></i> ${state.user.phone_verified ? "Verified mobile" : "Account active"}</span>
                        </span>
                    </button>
                    <button id="kwaToggleGoldCard" class="kwa-profile-mini-gold is-hint" type="button" aria-label="Show Gold membership card" aria-controls="kwaProfileGoldCard" aria-expanded="false" title="Show or hide your Gold card">${miniGoldCardMarkup()}</button>
                    <button id="kwaProfileDetailsChevron" class="kwa-profile-chevron-button" type="button" aria-label="Show profile details" aria-controls="kwaProfileDetails" aria-expanded="false"><i class="fas fa-chevron-down kwa-profile-chevron" aria-hidden="true"></i></button>
                    <button id="kwaEditProfile" class="kwa-profile-edit" type="button" aria-label="Edit profile"><i class="fas fa-pen"></i></button>
                </div>
                <div id="kwaProfileDetails" class="kwa-profile-summary" hidden>` : `
                <details class="kwa-profile-details">
                    <summary class="kwa-profile-badge">
                        <div class="kwa-profile-badge-glow"></div>
                        <div class="kwa-avatar kwa-profile-badge-avatar">${avatarContent()}<span class="kwa-profile-online" aria-label="Active account"></span></div>
                        <div class="kwa-profile-badge-copy">
                            <span class="kwa-eyebrow ${goldMember ? "kwa-profile-gold-status" : ""}">${goldMember ? '<i class="fas fa-crown"></i> GOLD MEMBER' : "KWIKKWASH MEMBER"}</span>
                            <h2>${escapeHtml(state.user.name || "Your account")}</h2>
                            <p><i class="fas fa-circle-check"></i> ${state.user.phone_verified ? "Verified mobile" : "Account active"} <span>· Tap for details</span></p>
                        </div>
                        <i class="fas fa-chevron-down kwa-profile-chevron" aria-hidden="true"></i>
                    </summary>
                    <div class="kwa-profile-summary">`}
                        <div><i class="fas fa-mobile-screen"></i><span><small>Mobile</small><strong>${escapeHtml(state.user.phone || "Not added")}</strong></span></div>
                        <div><i class="fas fa-car-side"></i><span><small>Saved selection</small><strong>${escapeHtml(preferenceLabel || "Choose city and vehicle")}</strong></span></div>
                        <div><i class="fas fa-location-dot"></i><span><small>Address</small><strong>${escapeHtml(defaultAddress?.address || "Add your address")}</strong></span></div>
                        <div><i class="fas fa-handshake-angle"></i><span><small>Service readiness</small><strong>${escapeHtml(readinessConsents.length ? readinessConsents.join(" · ") : "Confirm during service selection")}</strong></span></div>
                    </div>
                ${profileGoldCard ? "" : `</details>
                <button id="kwaEditProfile" class="kwa-profile-edit" type="button" aria-label="Edit profile"><i class="fas fa-pen"></i></button>`}
            </section>
            ${profileGoldCard ? `<section id="kwaProfileGoldCard" class="kwa-profile-membership" aria-label="Your Gold membership" hidden>${profileGoldCard}</section>` : ""}
            ${notificationMarkup()}
            ${walletMarkup(walletData)}
            ${referralMarkup(walletData.referral)}
            <section class="kwa-account-section">
                <h3>Previous bookings <span>${bookings.length}</span></h3>
                <div id="kwaBookingList" class="kwa-booking-list" aria-live="polite">
                    ${bookings.length ? bookingRowsMarkup(bookings, visibleBookingCount) : `<p class="kwa-empty">Your bookings will appear here.</p>`}
                </div>
                ${bookings.length > BOOKING_BATCH_SIZE ? `
                    <div class="kwa-booking-controls">
                        <span id="kwaBookingCount" aria-live="polite">Showing ${visibleBookingCount} of ${bookings.length}</span>
                        <div>
                            <button id="kwaBookingsLess" type="button" hidden><i class="fas fa-chevron-up"></i> Show less</button>
                            <button id="kwaBookingsMore" type="button">Load more <i class="fas fa-chevron-down"></i></button>
                        </div>
                    </div>
                ` : ""}
            </section>
            ${Array.isArray(offers) && offers.length ? `<section class="kwa-account-section kwa-offers-section">
                <h3>Exclusive offers <span>${offers.length}</span></h3>
                ${offerCardsMarkup(offers)}
            </section>` : ""}
            <nav class="kwa-menu-links kwa-member-links" aria-label="Account links">
                <a href="${PRODUCT_URL}"><i class="fas fa-calendar-check"></i><span><strong>Book a service</strong><small>Choose a service and slot</small></span><i class="fas fa-chevron-right"></i></a>
                <a href="https://vbo.co.in/kwikkwash/teamlogin/"><i class="fas fa-briefcase"></i><span><strong>Corporate login</strong><small>Team access</small></span><i class="fas fa-chevron-right"></i></a>
            </nav>
            <div class="kwa-logout-row">
                <button id="kwaLogout" type="button"><i class="fas fa-arrow-right-from-bracket"></i><span><strong>Logout</strong><small>This device only</small></span></button>
                <button id="kwaLogoutAll" type="button"><i class="fas fa-shield-halved"></i><span><strong>Logout everywhere</strong><small>End all sessions</small></span></button>
            </div>
            <button id="kwaDeleteAccount" class="kwa-delete-account" type="button"><i class="fas fa-trash-can"></i> Delete account</button>
        `;
        const profileDetails = document.getElementById("kwaProfileDetails");
        const detailTrigger = document.getElementById("kwaToggleProfileDetails");
        const detailChevron = document.getElementById("kwaProfileDetailsChevron");
        const toggleProfileDetails = () => {
            if (!profileDetails) return;
            profileDetails.hidden = !profileDetails.hidden;
            const expanded = !profileDetails.hidden;
            detailTrigger?.setAttribute("aria-expanded", String(expanded));
            detailChevron?.setAttribute("aria-expanded", String(expanded));
            detailChevron?.setAttribute("aria-label", expanded ? "Hide profile details" : "Show profile details");
        };
        detailTrigger?.addEventListener("click", toggleProfileDetails);
        detailChevron?.addEventListener("click", toggleProfileDetails);

        const miniGold = document.getElementById("kwaToggleGoldCard");
        let goldAnimation = null;
        miniGold?.addEventListener("click", () => {
            const card = document.getElementById("kwaProfileGoldCard");
            if (!card) return;
            const open = miniGold.getAttribute("aria-expanded") !== "true";
            const fromHeight = card.hidden ? 0 : card.getBoundingClientRect().height;
            const fromOpacity = card.hidden ? 0 : Number(getComputedStyle(card).opacity);
            goldAnimation?.cancel();
            goldAnimation = null;
            miniGold.classList.remove("is-hint");
            miniGold.setAttribute("aria-expanded", String(open));
            miniGold.setAttribute("aria-label", open ? "Hide Gold membership card" : "Show Gold membership card");
            card.hidden = false;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof card.animate !== "function") {
                card.style.removeProperty("overflow");
                card.hidden = !open;
                return;
            }
            const toHeight = open ? card.getBoundingClientRect().height : 0;
            card.style.overflow = "hidden";
            const animation = card.animate(
                [{height: fromHeight + "px", opacity: fromOpacity}, {height: toHeight + "px", opacity: open ? 1 : 0}],
                {duration: 210, easing: "ease-out", fill: "both"}
            );
            goldAnimation = animation;
            animation.onfinish = () => {
                if (goldAnimation !== animation) return;
                card.hidden = !open;
                card.style.removeProperty("overflow");
                goldAnimation = null;
                animation.cancel();
            };
        });
        document.getElementById("kwaEditProfile").addEventListener("click", () => {
            renderProfileCompletion({ inDrawer: true });
        });
        document.getElementById("kwaNotificationToggle")?.addEventListener("click", toggleNotifications);
        inspectNotificationState();
        document.querySelector("[data-membership-template]")?.addEventListener("click", event => {
            const templateId = event.currentTarget.dataset.membershipTemplate;
            if (!templateId) return;
            localStorage.setItem(MEMBERSHIP_INTENT_KEY, templateId);
            window.dispatchEvent(new CustomEvent("kwikkwash:membership-intent", { detail: { templateId } }));
            if (IS_HOME_PAGE) {
                window.location.href = PRODUCT_URL;
                return;
            }
            closeDrawer();
            if (typeof window.showToast === "function") window.showToast("Gold membership selected for your next booking");
        });
        document.querySelector("[data-referral-share]")?.addEventListener("click", async event => {
            const link = event.currentTarget.dataset.referralLink;
            if (!link) return;
            const shareData = {
                title: "Kwikkwash Referral Coins",
                text: event.currentTarget.dataset.referralText || "Book Kwikkwash from my link. After your completed service, we both earn Kwikk Coins.",
                url: link,
            };
            try {
                if (navigator.share) await navigator.share(shareData);
                else {
                    await navigator.clipboard.writeText(`${shareData.text} ${link}`);
                    if (typeof window.showToast === "function") window.showToast("Referral link copied");
                }
            } catch (error) {
                if (error?.name !== "AbortError" && typeof window.showToast === "function") window.showToast("Could not share referral link");
            }
        });
        const bookingList = document.getElementById("kwaBookingList");
        const bookingCount = document.getElementById("kwaBookingCount");
        const bookingsMore = document.getElementById("kwaBookingsMore");
        const bookingsLess = document.getElementById("kwaBookingsLess");
        const updateBookingHistory = () => {
            if (!bookingList || !bookings.length) return;
            bookingList.innerHTML = bookingRowsMarkup(bookings, visibleBookingCount);
            if (bookingCount) bookingCount.textContent = `Showing ${visibleBookingCount} of ${bookings.length}`;
            if (bookingsMore) bookingsMore.hidden = visibleBookingCount >= bookings.length;
            if (bookingsLess) bookingsLess.hidden = visibleBookingCount <= BOOKING_BATCH_SIZE;
        };
        bookingsMore?.addEventListener("click", () => {
            visibleBookingCount = Math.min(visibleBookingCount + BOOKING_BATCH_SIZE, bookings.length);
            updateBookingHistory();
            if (bookingsMore.hidden) bookingsLess?.focus();
        });
        bookingsLess?.addEventListener("click", () => {
            visibleBookingCount = Math.min(BOOKING_BATCH_SIZE, bookings.length);
            updateBookingHistory();
            bookingsMore?.focus();
        });
        document.getElementById("kwaLogout").addEventListener("click", () => logout(false));
        document.getElementById("kwaLogoutAll").addEventListener("click", () => logout(true));
        document.getElementById("kwaDeleteAccount").addEventListener("click", () => renderAccountDeletionWarning(bookings));
    }

    function activeBookingCount(bookings) {
        const terminal = new Set(["completed", "complete", "cancelled", "canceled", "rejected"]);
        return (bookings || []).filter(booking => !terminal.has(String(booking.status || "pending").trim().toLowerCase())).length;
    }

    function renderAccountDeletionWarning(bookings = []) {
        state.deletionFlow = {
            reason: "",
            activeBookingCount: activeBookingCount(bookings),
            challenge: null,
            deletionToken: "",
        };
        closeDrawer();
        const activeWarning = state.deletionFlow.activeBookingCount
            ? `<div class="kwa-delete-alert"><i class="fas fa-triangle-exclamation"></i><span>You have ${state.deletionFlow.activeBookingCount} active or upcoming booking${state.deletionFlow.activeBookingCount === 1 ? "" : "s"}. They will remain active after account deletion.</span></div>`
            : "";
        modalBody().innerHTML = `
            <div class="kwa-auth-heading kwa-delete-heading">
                <span class="kwa-eyebrow">PERMANENT ACTION</span>
                <h2 id="kwaModalTitle">Delete your account?</h2>
                <p>Your profile, saved addresses, login sessions, offers and profile picture will be removed permanently.</p>
            </div>
            <form id="kwaDeleteWarningForm" class="kwa-form">
                ${activeWarning}
                <div class="kwa-delete-retained"><i class="fas fa-file-shield"></i><span>Booking and invoice records will remain unchanged for operational purposes.</span></div>
                <label for="kwaDeleteReason">Reason (optional)</label>
                <textarea id="kwaDeleteReason" maxlength="500" rows="3" placeholder="Tell us why you are leaving"></textarea>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert"></p>
                <button id="kwaDeleteSendOtp" class="kwa-danger-button" type="submit">Continue with OTP</button>
                <button id="kwaDeleteCancel" class="kwa-neutral-button" type="button">Keep my account</button>
            </form>
        `;
        document.getElementById("kwaDeleteWarningForm").addEventListener("submit", requestAccountDeletionOtp);
        document.getElementById("kwaDeleteCancel").addEventListener("click", closeModal);
        openModal();
    }

    async function requestAccountDeletionOtp(event) {
        event?.preventDefault();
        const reasonInput = document.getElementById("kwaDeleteReason");
        if (reasonInput) state.deletionFlow.reason = reasonInput.value.trim();
        const button = document.getElementById("kwaDeleteSendOtp") || document.getElementById("kwaDeleteResendOtp");
        setBusy(button, true, "Sending OTP");
        setInlineMessage("");
        try {
            const response = await authFetch("/delete-account/request-otp", { method: "POST" });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Deletion OTP could not be sent"));
            state.deletionFlow.challenge = data;
            state.deletionFlow.activeBookingCount = Number(data.active_booking_count || 0);
            renderAccountDeletionOtp();
        } catch (error) {
            setInlineMessage(error.message);
        } finally {
            setBusy(button, false);
        }
    }

    function renderAccountDeletionOtp() {
        const challenge = state.deletionFlow.challenge;
        state.deletionSubmitting = false;
        modalBody().innerHTML = `
            <div class="kwa-auth-heading kwa-delete-heading">
                <span class="kwa-eyebrow">CONFIRM YOUR IDENTITY</span>
                <h2 id="kwaModalTitle">Enter the 6-digit code</h2>
                <p>Deletion OTP sent by text message to <strong>${escapeHtml(challenge.sent_to)}</strong>.</p>
            </div>
            <form id="kwaDeleteOtpForm" class="kwa-form">
                <input id="kwaDeleteOtp" class="kwa-otp-input" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="000000" required>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert"></p>
                <div class="kwa-secondary-actions">
                    <button id="kwaDeleteOtpCancel" type="button">Cancel deletion</button>
                    <button id="kwaDeleteResendOtp" type="button" disabled>Resend in <span>${challenge.resend_after || 60}</span>s</button>
                </div>
            </form>
        `;
        document.getElementById("kwaDeleteOtpForm").addEventListener("submit", verifyAccountDeletionOtp);
        document.getElementById("kwaDeleteOtpCancel").addEventListener("click", closeModal);
        const input = document.getElementById("kwaDeleteOtp");
        input.addEventListener("input", () => {
            input.value = input.value.replace(/\D/g, "").slice(0, 6);
            if (input.value.length === 6) verifyAccountDeletionOtp();
            else setInlineMessage("");
        });
        let remaining = challenge.resend_after || 60;
        const timer = setInterval(() => {
            const button = document.getElementById("kwaDeleteResendOtp");
            if (!button) return clearInterval(timer);
            remaining -= 1;
            button.querySelector("span").textContent = Math.max(remaining, 0);
            if (remaining <= 0) {
                clearInterval(timer);
                button.disabled = false;
                button.textContent = "Resend code";
                button.onclick = requestAccountDeletionOtp;
            }
        }, 1000);
        setTimeout(() => input.focus(), 60);
    }

    async function verifyAccountDeletionOtp(event) {
        event?.preventDefault();
        const input = document.getElementById("kwaDeleteOtp");
        if (!input || input.value.length !== 6 || state.deletionSubmitting) return;
        state.deletionSubmitting = true;
        input.disabled = true;
        setInlineMessage("Verifying code...", "success");
        let verified = false;
        try {
            const response = await authFetch("/delete-account/verify-otp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ challenge_id: state.deletionFlow.challenge.challenge_id, otp: input.value }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Verification failed"));
            verified = true;
            state.deletionFlow.deletionToken = data.deletion_token;
            renderAccountDeletionFinal();
        } catch (error) {
            setInlineMessage(error.message);
            input.value = "";
        } finally {
            state.deletionSubmitting = false;
            if (!verified && input.isConnected) {
                input.disabled = false;
                input.focus();
            }
        }
    }

    function renderAccountDeletionFinal() {
        const count = state.deletionFlow.activeBookingCount;
        modalBody().innerHTML = `
            <div class="kwa-auth-heading kwa-delete-heading">
                <span class="kwa-eyebrow">FINAL CONFIRMATION</span>
                <h2 id="kwaModalTitle">This cannot be undone</h2>
                <p>Type <strong>DELETE</strong> below to permanently remove your account.</p>
            </div>
            <form id="kwaDeleteConfirmForm" class="kwa-form">
                ${count ? `<div class="kwa-delete-alert"><i class="fas fa-triangle-exclamation"></i><span>${count} active or upcoming booking${count === 1 ? "" : "s"} will remain active and unchanged.</span></div>` : ""}
                <div class="kwa-delete-retained"><i class="fas fa-database"></i><span>Your booking records will not be deleted.</span></div>
                <label for="kwaDeleteConfirmation">Type DELETE</label>
                <input id="kwaDeleteConfirmation" type="text" autocomplete="off" autocapitalize="characters" placeholder="DELETE" required>
                <p id="kwaInlineMessage" class="kwa-inline-message" role="alert"></p>
                <button id="kwaDeletePermanent" class="kwa-danger-button" type="submit" disabled>Permanently delete account</button>
                <button id="kwaDeleteFinalCancel" class="kwa-neutral-button" type="button">Cancel</button>
            </form>
        `;
        const confirmation = document.getElementById("kwaDeleteConfirmation");
        const deleteButton = document.getElementById("kwaDeletePermanent");
        confirmation.addEventListener("input", () => {
            confirmation.value = confirmation.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6);
            deleteButton.disabled = confirmation.value !== "DELETE";
        });
        document.getElementById("kwaDeleteConfirmForm").addEventListener("submit", confirmAccountDeletion);
        document.getElementById("kwaDeleteFinalCancel").addEventListener("click", closeModal);
        setTimeout(() => confirmation.focus(), 60);
    }

    async function confirmAccountDeletion(event) {
        event.preventDefault();
        const confirmation = document.getElementById("kwaDeleteConfirmation").value;
        if (confirmation !== "DELETE") return;
        const button = document.getElementById("kwaDeletePermanent");
        setBusy(button, true, "Deleting account");
        setInlineMessage("");
        try {
            const response = await authFetch("/delete-account/confirm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    deletion_token: state.deletionFlow.deletionToken,
                    confirmation,
                    reason: state.deletionFlow.reason || null,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiMessage(data, "Account could not be deleted"));
            clearTokens();
            state.deletionFlow = null;
            updateAccountButton();
            syncBookingFields();
            modalBody().innerHTML = `
                <div class="kwa-delete-success">
                    <span><i class="fas fa-check"></i></span>
                    <h2 id="kwaModalTitle">Account deleted</h2>
                    <p>Your profile has been removed permanently. Existing booking records remain unchanged.</p>
                    <button id="kwaDeleteDone" class="kwa-primary-button" type="button">Done</button>
                </div>
            `;
            document.getElementById("kwaDeleteDone").addEventListener("click", closeModal);
        } catch (error) {
            setInlineMessage(error.message);
            setBusy(button, false);
        }
    }

    async function logout(allDevices) {
        try {
            if (allDevices) {
                await authFetch("/logout-all", { method: "POST" });
            } else if (state.refreshToken) {
                await fetch(`${API_ROOT}/logout`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ refresh_token: state.refreshToken }),
                });
            }
        } finally {
            clearTokens();
            updateAccountButton();
            syncBookingFields();
            closeModal();
            closeDrawer();
        }
    }

    async function savePreferences(city, vehicleType) {
        if (!state.user) return null;
        const preferredCity = String(city || "").replace(/\s+/g, " ").trim();
        const preferredVehicleType = String(vehicleType || "").replace(/\s+/g, " ").trim().toLowerCase();
        if (
            preferredCity === String(state.user.preferred_city || "") &&
            preferredVehicleType === String(state.user.preferred_vehicle_type || "")
        ) return state.user;
        const response = await authFetch("/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ preferred_city: preferredCity, preferred_vehicle_type: preferredVehicleType }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiMessage(data, "Preferences could not be saved"));
        state.user = data.customer;
        updateAccountButton();
        return state.user;
    }

    async function saveRequirementConsents(requirements = []) {
        if (!state.user) return null;
        const existing = Array.isArray(state.user.service_requirement_consents)
            ? state.user.service_requirement_consents
            : [];
        const merged = [];
        const seen = new Set();
        [...existing, ...requirements].forEach(item => {
            const value = String(item || "").replace(/\s+/g, " ").trim();
            const key = value.toLowerCase();
            if (value && !seen.has(key)) {
                seen.add(key);
                merged.push(value);
            }
        });
        const response = await authFetch("/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ service_requirement_consents: merged }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiMessage(data, "Service confirmation could not be saved"));
        state.user = data.customer;
        return state.user;
    }

    async function saveAddress(payload, addressId = "") {
        const response = await authFetch(addressId ? `/addresses/${encodeURIComponent(addressId)}` : "/addresses", {
            method: addressId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiMessage(data, "Address could not be saved"));
        await loadMe();
        window.dispatchEvent(new CustomEvent("kwikkwash:profile-updated", { detail: { user: state.user } }));
        return data.address;
    }

    async function deleteAddress(addressId) {
        const response = await authFetch(`/addresses/${encodeURIComponent(addressId)}`, { method: "DELETE" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiMessage(data, "Address could not be deleted"));
        await loadMe();
        window.dispatchEvent(new CustomEvent("kwikkwash:profile-updated", { detail: { user: state.user } }));
        return true;
    }

    function syncBookingFields() {
        const phoneInput = document.getElementById("userPhone");
        if (phoneInput && state.user?.phone_verified && state.user.phone) {
            phoneInput.value = state.user.phone.replace(/^\+91/, "");
            phoneInput.readOnly = true;
            phoneInput.classList.add("is-verified");
        } else if (phoneInput) {
            phoneInput.readOnly = false;
            phoneInput.classList.remove("is-verified");
        }
        const addressInput = document.getElementById("userAddress");
        const defaultAddress = state.user?.addresses?.find(item => item.is_default);
        const addressValue = addressInput?.value.trim() || "";
        if (addressInput && defaultAddress && (!addressValue || addressValue.endsWith(","))) {
            addressInput.value = defaultAddress.address;
            if (defaultAddress.lat != null && defaultAddress.lng != null) {
                window.__selectedMapAddress = defaultAddress.address;
                window.__selectedMapAddressRaw = defaultAddress.address;
                window.__selectedMapCoords = { lat: defaultAddress.lat, lng: defaultAddress.lng };
            }
        }
    }

    async function requireBookingIdentity(phone) {
        const requestedPhone = String(phone || "").replace(/\D/g, "").slice(-10);
        const currentUser = await loadMe(); if (!currentUser && (state.accessToken || state.refreshToken)) { if (typeof window.showToast === "function") window.showToast("Could not verify your account. Check your connection and retry."); return null; }
        const verifiedPhone = String(currentUser?.phone || "").replace(/\D/g, "").slice(-10);
        const sameVerifiedMobile = Boolean(
            currentUser?.phone_verified &&
            verifiedPhone &&
            (!requestedPhone || requestedPhone === verifiedPhone)
        );
        if (sameVerifiedMobile) {
            syncBookingFields();
            if (currentUser.name) return currentUser;
            if (state.bookingResolver) state.bookingResolver(null);
            return new Promise(resolve => {
                state.bookingResolver = resolve;
                renderProfileCompletion({ inDrawer: true });
            });
        }
        if (state.bookingResolver) state.bookingResolver(null);
        return new Promise(resolve => {
            state.bookingResolver = resolve;
            renderIdentifier({ forcePhone: true, type: "phone", identifier: requestedPhone, compact: true });
            document.getElementById("kwaModal")?.classList.add("is-compact-auth");
            openModal();
        });
    }

    async function init() {
        try {
            captureReferralCode();
            injectUi();
            updateAccountButton();
            await loadMe();
            if (IS_HOME_PAGE) {
                setTimeout(() => {
                    if (state.user) showHomeOfferIfEligible();
                    else openHomeVerification();
                }, PROMPT_DELAY_MS);
            }
        } finally {
            if (resolveReady) {
                resolveReady(state.user);
                resolveReady = null;
            }
        }
    }

    window.KwikkwashAuth = {
        renderBookingMembershipCard: payload => membershipMarkup(payload, true, null, { compact: true }),
        init,
        authFetch,
        getUser: () => state.user,
        loadMe,
        whenReady: () => ready,
        savePreferences,
        saveRequirementConsents,
        saveAddress,
        deleteAddress,
        open: () => {
            if (state.user) {
                renderAccount();
                return;
            }
            renderIdentifier({ forcePhone: true, compact: true });
            openModal();
        },
        openProfile: renderAccount,
        requireBookingIdentity,
        syncBookingFields,
        getMembershipIntent: () => localStorage.getItem(MEMBERSHIP_INTENT_KEY) || "",
        clearMembershipIntent: () => localStorage.removeItem(MEMBERSHIP_INTENT_KEY),
        getPendingReferralCode: () => localStorage.getItem(REFERRAL_CODE_KEY) || "",
        clearPendingReferralCode: () => {
            localStorage.removeItem(REFERRAL_CODE_KEY);
            state.referralClaimCode = "";
        },
        alertEvent, bookingAlertEligible, laterAlerts,
        getNotificationStatus: inspectNotificationState,
        enableNotifications,
        disableNotifications,
    };

    document.addEventListener("DOMContentLoaded", init);
})();
