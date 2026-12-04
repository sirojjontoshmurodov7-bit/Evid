const state = {
    token: localStorage.getItem("evid_token") || "",
    user: null,
    guest: localStorage.getItem("evid_mode") === "guest",
    courses: [],
    courseDetails: {},
    progress: [],
    adminOverview: null,
    adminUsers: [],
    authMode: "login",
    toastTimer: null,
    playerCleanup: null,
    demoMode: false,
};

const root = document.getElementById("app-root");
const topbarNav = document.getElementById("topbar-nav");
const topbarActions = document.getElementById("topbar-actions");
const authModal = document.getElementById("auth-modal");
const authForm = document.getElementById("auth-form");
const authSubmit = document.getElementById("auth-submit");
const fullNameWrapper = document.getElementById("full-name-wrapper");
const toast = document.getElementById("toast");


function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;",
    }[char]));
}


function renderLoadingView(message = "Platforma yuklanmoqda...") {
    return `
        <section class="loading-view">
            <div class="loader"></div>
            <p>${escapeHtml(message)}</p>
        </section>
    `;
}


function renderErrorView(message = "Nimadir xato ketdi.") {
    return `
        <section class="error-state">
            <div class="eyebrow">Xatolik</div>
            <h2>Sahifa ochilmadi</h2>
            <p class="panel-copy">${escapeHtml(message)}</p>
            <div class="action-row">
                <button class="primary-btn" type="button" data-route="/landing">Bosh sahifaga qaytish</button>
                <button class="soft-btn" type="button" data-route="/courses">Kurslarni ko‘rish</button>
            </div>
        </section>
    `;
}


function formatDuration(seconds) {
    if (!seconds || Number.isNaN(Number(seconds))) {
        return "Noma'lum davomiylik";
    }

    const totalMinutes = Math.max(1, Math.round(Number(seconds) / 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0 && minutes > 0) {
        return `${hours} soat ${minutes} daqiqa`;
    }
    if (hours > 0) {
        return `${hours} soat`;
    }
    return `${totalMinutes} daqiqa`;
}


function formatWatchPosition(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;

    if (hours > 0) {
        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}


function formatDate(value) {
    if (!value) {
        return "hozir";
    }

    try {
        return new Intl.DateTimeFormat("uz-UZ", {
            dateStyle: "medium",
            timeStyle: "short",
        }).format(new Date(value));
    } catch (_) {
        return value;
    }
}


function normalizeErrorMessage(payload, fallback = "So‘rov bajarilmadi") {
    if (!payload) {
        return fallback;
    }

    if (typeof payload.detail === "string") {
        return payload.detail;
    }

    if (Array.isArray(payload.detail)) {
        return payload.detail.map((item) => item.msg || item.message || "Xatolik").join(", ");
    }

    return fallback;
}


async function api(path, options = {}) {
    const {
        method = "GET",
        body,
        headers = {},
        skipAuth = false,
    } = options;

    const requestOptions = {
        method,
        headers: { ...headers },
    };

    if (!skipAuth && state.token) {
        requestOptions.headers.Authorization = `Bearer ${state.token}`;
    }

    if (body !== undefined) {
        if (body instanceof FormData) {
            requestOptions.body = body;
        } else {
            requestOptions.body = JSON.stringify(body);
            requestOptions.headers["Content-Type"] = "application/json";
        }
    }

    const response = await fetch(path, requestOptions);
    const rawText = await response.text();
    let payload = null;

    if (rawText) {
        try {
            payload = JSON.parse(rawText);
        } catch (_) {
            payload = rawText;
        }
    }

    if (!response.ok) {
        if (response.status === 401 && !skipAuth && state.token) {
            clearSession(true);
        }

        const error = new Error(
            typeof payload === "object"
                ? normalizeErrorMessage(payload, `Server xatosi (${response.status})`)
                : String(payload || `Server xatosi (${response.status})`)
        );
        error.status = response.status;
        error.payload = payload;
        throw error;
    }

    return payload;
}


function showToast(message) {
    clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.remove("hidden");
    state.toastTimer = setTimeout(() => toast.classList.add("hidden"), 3600);
}


function setRoute(path) {
    const normalized = path.startsWith("#") ? path : `#${path.startsWith("/") ? path : `/${path}`}`;
    if (window.location.hash === normalized) {
        renderRoute();
        return;
    }
    window.location.hash = normalized;
}


function getRouteParts() {
    const hash = window.location.hash.replace(/^#\/?/, "");
    return hash ? hash.split("/").filter(Boolean) : [];
}


function getSessionName() {
    if (state.user?.full_name) {
        return state.user.full_name;
    }
    return state.guest ? "Mehmon" : "Kelajakdagi talaba";
}


function saveToken(token) {
    if (token !== state.token) {
        // Lesson links depend on who asks, so cached course details are stale now.
        state.courseDetails = {};
    }
    state.token = token;
    if (token) {
        localStorage.setItem("evid_token", token);
    } else {
        localStorage.removeItem("evid_token");
    }
}


function clearSession(silent = false) {
    saveToken("");
    state.user = null;
    state.progress = [];
    state.guest = false;
    localStorage.removeItem("evid_mode");

    if (!silent) {
        showToast("Sessiya yopildi.");
    }
}


function activateGuestMode() {
    clearSession(true);
    state.guest = true;
    localStorage.setItem("evid_mode", "guest");
    showToast("Guest mode yoqildi. Progress saqlanmaydi, lekin kurslarni ko‘rishingiz mumkin.");
    setRoute("/dashboard");
}


function openAuthModal(mode = "login") {
    state.authMode = mode;
    syncAuthModal();
    authModal.classList.remove("hidden");
    authModal.setAttribute("aria-hidden", "false");
}


function closeAuthModal() {
    authModal.classList.add("hidden");
    authModal.setAttribute("aria-hidden", "true");
}


function syncAuthModal() {
    const isRegister = state.authMode === "register";
    fullNameWrapper.classList.toggle("hidden", !isRegister);
    authSubmit.textContent = isRegister ? "Register qilish" : "Login qilish";

    document.querySelectorAll("[data-auth-tab]").forEach((button) => {
        button.classList.toggle("active", button.dataset.authTab === state.authMode);
    });
}


async function loadCourses(force = false) {
    if (state.courses.length > 0 && !force) {
        return state.courses;
    }

    state.courses = await api("/api/courses/", { skipAuth: true });
    return state.courses;
}


function syncCourseDetail(detail) {
    state.courseDetails[detail.id] = detail;
    const courseIndex = state.courses.findIndex((course) => course.id === detail.id);
    if (courseIndex >= 0) {
        state.courses[courseIndex] = { ...state.courses[courseIndex], ...detail };
    } else {
        state.courses.push(detail);
    }
}


async function loadCourseDetail(courseId, force = false) {
    const numericId = Number(courseId);
    if (!force && state.courseDetails[numericId]) {
        return state.courseDetails[numericId];
    }

    const detail = await api(`/api/courses/${numericId}`);
    syncCourseDetail(detail);
    return detail;
}


async function loadProgress() {
    if (!state.token) {
        state.progress = [];
        return state.progress;
    }

    state.progress = await api("/api/progress/my");
    return state.progress;
}


async function hydrateSession() {
    if (!state.token) {
        return;
    }

    try {
        state.user = await api("/api/auth/me");
        state.guest = false;
        localStorage.removeItem("evid_mode");
        await loadProgress();
    } catch (_) {
        clearSession(true);
        showToast("Sessiya tugagan. Qaytadan login qiling.");
    }
}


async function loadAdminData() {
    if (!state.user || state.user.role !== "admin") {
        return;
    }

    state.adminOverview = await api("/api/admin/overview");
    state.adminUsers = await api("/api/admin/users");
    await Promise.all(state.courses.map((course) => loadCourseDetail(course.id)));
}


function getCourseById(courseId) {
    return state.courseDetails[courseId] || state.courses.find((course) => course.id === courseId) || null;
}


function getProgressRecord(videoId) {
    return state.progress.find((record) => record.video_id === videoId) || null;
}


function getCourseProgress(course) {
    const totalVideos = Number(course.video_count || course.videos?.length || 0);
    if (!totalVideos) {
        return 0;
    }

    const detail = state.courseDetails[course.id];
    const durationMap = new Map((detail?.videos || []).map((video) => [video.id, Number(video.duration || 0)]));

    const units = state.progress
        .filter((record) => record.course_id === course.id)
        .reduce((sum, record) => {
            if (record.completed) {
                return sum + 1;
            }

            if (record.watched_time > 0) {
                const duration = Number(record.video_duration || durationMap.get(record.video_id) || 0);
                const partial = duration ? Math.min(record.watched_time / duration, 0.95) : 0.35;
                return sum + partial;
            }

            return sum;
        }, 0);

    return Math.min(100, Math.round((units / totalVideos) * 100));
}


function getLastProgress() {
    if (!state.progress.length) {
        return null;
    }

    return [...state.progress].sort((left, right) => new Date(right.updated_at) - new Date(left.updated_at))[0];
}


function getCourseResumeVideo(course) {
    const detail = state.courseDetails[course.id] || course;
    const latestRecord = [...state.progress]
        .filter((record) => record.course_id === course.id)
        .sort((left, right) => new Date(right.updated_at) - new Date(left.updated_at))[0];

    if (latestRecord && detail.videos?.length) {
        return detail.videos.find((video) => video.id === latestRecord.video_id) || detail.videos[0];
    }

    return detail.videos?.[0] || null;
}


function renderTopbar() {
    const [currentSection = state.user || state.guest ? "dashboard" : "landing"] = getRouteParts();
    const links = [
        {
            label: state.user || state.guest ? "Dashboard" : "Platforma",
            route: state.user || state.guest ? "/dashboard" : "/landing",
            key: state.user || state.guest ? "dashboard" : "landing",
        },
        { label: "Kurslar", route: "/courses", key: "courses" },
    ];

    if (state.user?.role === "admin") {
        links.push({ label: "Admin", route: "/admin", key: "admin" });
    }

    topbarNav.innerHTML = links.map((item) => `
        <button type="button" class="nav-link ${currentSection === item.key ? "active" : ""}" data-route="${item.route}">
            ${escapeHtml(item.label)}
        </button>
    `).join("");

    if (state.user) {
        topbarActions.innerHTML = `
            <span class="user-pill">${escapeHtml(state.user.full_name)} • ${escapeHtml(state.user.role)}</span>
            <button type="button" class="soft-btn" data-action="logout">Chiqish</button>
        `;
        return;
    }

    if (state.guest) {
        topbarActions.innerHTML = `
            <span class="guest-pill">Guest mode</span>
            <button type="button" class="soft-btn" data-action="open-auth-login">Login</button>
            <button type="button" class="outline-btn" data-action="leave-guest">Guestdan chiqish</button>
        `;
        return;
    }

    topbarActions.innerHTML = `
        <button type="button" class="soft-btn" data-action="open-auth-login">Login</button>
        <button type="button" class="primary-btn" data-action="open-auth-register">Register</button>
        <button type="button" class="outline-btn" data-action="enter-guest">Guest</button>
    `;
}


function courseCardMarkup(course) {
    const progress = state.user ? getCourseProgress(course) : 0;
    const progressLabel = state.user
        ? `${progress}% tugatilgan`
        : state.guest
            ? "Guest mode"
            : "Account ochsangiz progress saqlanadi";

    return `
        <article class="course-card" style="--accent:${escapeHtml(course.accent_color || "#0f766e")}">
            <div class="course-card-header">
                <div>
                    <div class="badge-row">
                        <span class="badge">${escapeHtml(course.category)}</span>
                        <span class="badge">${escapeHtml(course.level)}</span>
                    </div>
                    <h3>${escapeHtml(course.title)}</h3>
                </div>
                <span class="status-pill">${escapeHtml(course.video_count)} video</span>
            </div>

            <p>${escapeHtml(course.short_description || "")}</p>

            <div class="mini-meta">
                <span>${escapeHtml(course.instructor_name || "EViD Academy")}</span>
                <span>${escapeHtml(course.estimated_hours)} soat</span>
                <span>${escapeHtml(course.enrollment_count)} o‘quvchi</span>
            </div>

            <div class="progress-block">
                <div class="progress-top">
                    <span>${escapeHtml(progressLabel)}</span>
                    <strong>${state.user ? `${progress}%` : "Ready"}</strong>
                </div>
                <div class="progress-bar">
                    <span style="width:${state.user ? progress : 24}%"></span>
                </div>
            </div>

            <div class="action-row">
                <button type="button" class="primary-btn" data-route="/course/${course.id}">Kursni ochish</button>
            </div>
        </article>
    `;
}


function lessonListMarkup(video, courseId, activeVideoId = null) {
    const record = getProgressRecord(video.id);
    const isActive = Number(activeVideoId) === Number(video.id);
    const statusText = record?.completed
        ? "Tugatilgan"
        : record?.watched_time
            ? `${formatWatchPosition(record.watched_time)} gacha ko‘rilgan`
            : video.is_preview
                ? "Preview"
                : video.locked
                    ? "Ko‘rish uchun login qiling"
                    : "Yangi dars";

    return `
        <div class="lesson-item ${isActive ? "active" : ""}">
            <div class="lesson-card-header">
                <div class="lesson-index">${escapeHtml(video.position)}</div>
                <div class="lesson-item-copy">
                    <strong>${escapeHtml(video.title)}</strong>
                    <span class="helper">${escapeHtml(statusText)}</span>
                    <span class="helper">${escapeHtml(formatDuration(video.duration))}</span>
                </div>
            </div>
            <button class="soft-btn" type="button" data-route="/course/${courseId}/video/${video.id}">
                ${record?.watched_time ? "Davom etish" : "Ko‘rish"}
            </button>
        </div>
    `;
}


function renderLanding() {
    const totalStudents = state.courses.reduce((sum, course) => sum + Number(course.enrollment_count || 0), 0);
    const totalVideos = state.courses.reduce((sum, course) => sum + Number(course.video_count || 0), 0);

    return `
        <div class="page-stack">
            <section class="hero-panel">
                <div class="hero-grid">
                    <div>
                        <span class="eyebrow">Online o‘qishni tartibga soladigan aqlli platforma</span>
                        <h1>EViD sizga qayerda to‘xtaganingizni eslab qoladi va o‘qishni davom ettirishni osonlashtiradi.</h1>
                        <p class="lead">
                            Sammi yoki Mohirdev kabi platformalarga o‘xshash, lekin progressni aniq kuzatadigan,
                            kurslarni tartibli beradigan va admin uchun ham qulay boshqaruvga ega to‘liq video learning system.
                        </p>
                        <div class="cta-row" style="margin-top:24px">
                            <button class="primary-btn" type="button" data-action="open-auth-register">Ro‘yxatdan o‘tish</button>
                            <button class="soft-btn" type="button" data-action="enter-guest">Guest sifatida ko‘rish</button>
                            <button class="outline-btn" type="button" data-route="/courses">Kurslarni ko‘rish</button>
                        </div>
                        <div class="stat-row">
                            <span class="meta-pill">${escapeHtml(state.courses.length)} ta kurs</span>
                            <span class="meta-pill">${escapeHtml(totalVideos)} ta dars</span>
                            <span class="meta-pill">${escapeHtml(totalStudents)}+ demo o‘quvchi</span>
                        </div>
                    </div>

                    <aside class="hero-card">
                        <div>
                            <span class="eyebrow" style="background:rgba(255,255,255,0.14); color:white; border-color:rgba(255,255,255,0.12)">System qanday ishlaydi?</span>
                            <h3>Maktabga o‘xshash sodda model</h3>
                            <p>Admin — o‘qituvchi, user — o‘quvchi, courses — fanlar, videos — darslar, progress esa nechta va qayergacha ko‘rilganini eslab qoladi.</p>
                        </div>
                        <div class="hero-metrics">
                            <div class="metric-tile"><strong>Login</strong><span>Progress saqlanadi</span></div>
                            <div class="metric-tile"><strong>Guest</strong><span>Preview darslar</span></div>
                            <div class="metric-tile"><strong>Admin</strong><span>To‘liq boshqaruv</span></div>
                        </div>
                        ${state.demoMode ? `
                        <div class="action-row">
                            <button class="soft-btn" type="button" data-action="quick-login-demo-student">Student demo</button>
                            <button class="soft-btn" type="button" data-action="quick-login-demo-admin">Admin demo</button>
                        </div>` : ""}
                    </aside>
                </div>
            </section>

            <section class="panel">
                <div class="section-title">
                    <div>
                        <span class="eyebrow">Nima uchun kerak?</span>
                        <h2>EViD o‘qishni bir joyga jamlaydi</h2>
                    </div>
                    <p>Videolar ketma-ket beriladi, oxirgi ko‘rilgan dars eslab qolinadi, qaytib kirganda o‘sha joydan davom etasiz.</p>
                </div>
                <div class="feature-grid">
                    <article class="feature-card"><h3>Tartibli kurslar</h3><p>Kurslar kategoriyalar bo‘yicha ajratiladi va har bir dars ketma-ket beriladi.</p></article>
                    <article class="feature-card"><h3>Save Progress</h3><p>Video qaysi joyida to‘xtagan bo‘lsangiz, keyingi safar shu joyga qaytasiz.</p></article>
                    <article class="feature-card"><h3>Admin boshqaruvi</h3><p>Kurs yaratish, video yuklash va role management bir panelda ishlaydi.</p></article>
                </div>
            </section>

            <section class="panel">
                <div class="section-title">
                    <div>
                        <span class="eyebrow">Oddiy jarayon</span>
                        <h2>Siz bosadigan tugmadan databasegacha</h2>
                    </div>
                    <p>User request yuboradi, server ma’lumotni oladi, database saqlaydi va platforma o‘qishni uzluksiz davom ettiradi.</p>
                </div>
                <div class="timeline-grid">
                    <article class="timeline-card" data-step="1"><h3>Landing Page</h3><p>Login/Register yoki Guest rejimini tanlaysiz.</p></article>
                    <article class="timeline-card" data-step="2"><h3>Home Dashboard</h3><p>Kurslar, oxirgi ko‘rilgan video va progress ko‘rinadi.</p></article>
                    <article class="timeline-card" data-step="3"><h3>Course & Video</h3><p>Kurs ichida lesson list va player bilan dars ko‘rasiz.</p></article>
                    <article class="timeline-card" data-step="4"><h3>Save Progress</h3><p>Watched time saqlanadi va keyingi kirishda davom etasiz.</p></article>
                </div>
            </section>

            <section class="panel">
                <div class="section-title">
                    <div>
                        <span class="eyebrow">Demo kurslar</span>
                        <h2>Platformadagi tayyor yo‘nalishlar</h2>
                    </div>
                </div>
                <div class="courses-grid">${state.courses.map(courseCardMarkup).join("")}</div>
            </section>
        </div>
    `;
}


function renderCoursesPage() {
    return `
        <div class="page-stack">
            <section class="panel">
                <div class="section-title">
                    <div>
                        <span class="eyebrow">Courses</span>
                        <h1>Barcha kurslar bir joyda</h1>
                    </div>
                    <p>Har bir kursda video soni, o‘quvchilar soni va login qilingan bo‘lsa sizning progress ko‘rsatkichi ko‘rinadi.</p>
                </div>
                <div class="courses-grid">${state.courses.map(courseCardMarkup).join("")}</div>
            </section>
        </div>
    `;
}


function renderDashboard() {
    const lastProgress = getLastProgress();
    const lastCourse = lastProgress ? getCourseById(lastProgress.course_id) : null;
    const completedLessons = state.progress.filter((record) => record.completed).length;
    const startedLessons = state.progress.filter((record) => record.watched_time > 0).length;

    return `
        <div class="page-stack">
            <div class="dashboard-grid">
                <div class="dashboard-main">
                    <section class="dashboard-banner">
                        <span class="eyebrow">${state.guest ? "Guest dashboard" : "Shaxsiy kabinet"}</span>
                        <h1>${escapeHtml(getSessionName())}, o‘qishni davom ettirishga tayyormisiz?</h1>
                        <p>${state.guest ? "Guest modeda kurslarni ko‘rishingiz mumkin, lekin progress saqlanmaydi." : "Bu yerda sizning kurslaringiz, oxirgi ko‘rgan darsingiz va umumiy progress bir joyda jamlangan."}</p>
                        <div class="cta-row" style="margin-top:20px">
                            <button type="button" class="primary-btn" data-route="/courses">Kurslarni davom ettirish</button>
                            ${state.guest ? `<button type="button" class="soft-btn" data-action="open-auth-register">Account ochish</button>` : `<button type="button" class="soft-btn" data-route="/landing">Platforma overview</button>`}
                        </div>
                    </section>

                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Overview</span><h2>O‘qish ko‘rsatkichlari</h2></div>
                        </div>
                        <div class="summary-grid">
                            <article class="stat-card"><strong>${escapeHtml(state.courses.length)}</strong><span>Umumiy kurslar</span></article>
                            <article class="stat-card"><strong>${escapeHtml(completedLessons)}</strong><span>Tugatilgan darslar</span></article>
                            <article class="stat-card"><strong>${escapeHtml(startedLessons)}</strong><span>Boshlangan darslar</span></article>
                            <article class="stat-card"><strong>${state.guest ? "Guest" : "Saved"}</strong><span>${state.guest ? "Progress saqlanmaydi" : "Progress serverda saqlanadi"}</span></article>
                        </div>
                    </section>

                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Courses</span><h2>Tavsiya etilgan yo‘nalishlar</h2></div>
                        </div>
                        <div class="courses-grid">${state.courses.map(courseCardMarkup).join("")}</div>
                    </section>
                </div>

                <div class="dashboard-side">
                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Continue</span><h2>Oxirgi ko‘rilgan video</h2></div>
                        </div>
                        ${lastProgress && lastCourse ? `
                            <article class="lesson-card" style="--accent:${escapeHtml(lastCourse.accent_color || "#0f766e")}">
                                <h3>${escapeHtml(lastProgress.video_title || "Video")}</h3>
                                <p>${escapeHtml(lastCourse.title)}</p>
                                <div class="mini-meta">
                                    <span>${escapeHtml(formatWatchPosition(lastProgress.watched_time))}</span>
                                    <span>${escapeHtml(formatDate(lastProgress.updated_at))}</span>
                                </div>
                                <div class="action-row">
                                    <button class="primary-btn" type="button" data-route="/course/${lastCourse.id}/video/${lastProgress.video_id}">Davom etish</button>
                                </div>
                            </article>
                        ` : `
                            <article class="lesson-card">
                                <h3>Birinchi darsni boshlang</h3>
                                <p>Hali progress yo‘q. Biror kursni oching va video darsni ko‘rishni boshlang.</p>
                                <div class="action-row"><button class="primary-btn" type="button" data-route="/courses">Kurslarni ko‘rish</button></div>
                            </article>
                        `}
                    </section>

                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Strength</span><h2>EViD nimasi bilan kuchli?</h2></div>
                        </div>
                        <div class="feature-grid" style="grid-template-columns:1fr">
                            <article class="feature-card"><h3>Juda oddiy va tushunarli</h3><p>Landingdan playergacha bo‘lgan flow chalg‘itmaydi.</p></article>
                            <article class="feature-card"><h3>Admin boshqaruvi</h3><p>Kurs yaratish, MP4 upload qilish va user rollarini boshqarish bir panelda.</p></article>
                            <article class="feature-card"><h3>Video storage modeli</h3><p>Demo linklar tayyor, admin esa local video faylni serverga yuklay oladi.</p></article>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    `;
}


function renderCoursePage(course) {
    const progress = state.user ? getCourseProgress(course) : 0;
    const resumeVideo = getCourseResumeVideo(course);

    return `
        <div class="page-stack">
            <div class="course-detail-grid">
                <div class="course-main">
                    <section class="hero-panel" style="--accent:${escapeHtml(course.accent_color || "#0f766e")}">
                        <span class="eyebrow">${escapeHtml(course.category)} • ${escapeHtml(course.level)}</span>
                        <h1>${escapeHtml(course.title)}</h1>
                        <p class="lead">${escapeHtml(course.description || course.short_description || "")}</p>
                        <div class="mini-meta" style="margin-top:18px">
                            <span>${escapeHtml(course.instructor_name)}</span>
                            <span>${escapeHtml(course.video_count)} video</span>
                            <span>${escapeHtml(course.estimated_hours)} soat</span>
                            <span>${escapeHtml(course.enrollment_count)} o‘quvchi</span>
                        </div>
                        <div class="progress-block" style="margin-top:24px">
                            <div class="progress-top">
                                <span>${state.user ? "Kurs progressi" : state.guest ? "Guest mode" : "Progress login orqali saqlanadi"}</span>
                                <strong>${state.user ? `${progress}%` : state.guest ? "0%" : "Ready"}</strong>
                            </div>
                            <div class="progress-bar"><span style="width:${state.user ? progress : 22}%"></span></div>
                        </div>
                        <div class="cta-row" style="margin-top:24px">
                            <button type="button" class="primary-btn" data-route="${resumeVideo ? `/course/${course.id}/video/${resumeVideo.id}` : "/courses"}">${resumeVideo ? "Darsni boshlash" : "Kursga qaytish"}</button>
                            <button type="button" class="soft-btn" data-route="/courses">Boshqa kurslar</button>
                        </div>
                    </section>

                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Lessons</span><h2>Darslar ro‘yxati</h2></div>
                        </div>
                        <div class="lesson-list">${course.videos.map((video) => lessonListMarkup(video, course.id)).join("")}</div>
                    </section>
                </div>

                <aside class="course-side">
                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Siz uchun</span><h2>Bu kursdan nima olasiz?</h2></div>
                        </div>
                        <div class="feature-grid" style="grid-template-columns:1fr">
                            <article class="feature-card"><h3>Ketma-ket syllabus</h3><p>Har bir video oldingi dars ustiga quriladi, shu sababli o‘qish tartibli ketadi.</p></article>
                            <article class="feature-card"><h3>Qayta davom ettirish</h3><p>Login qilsangiz watched time saqlanadi va video qayta ochilganda o‘sha joydan davom etadi.</p></article>
                            <article class="feature-card"><h3>Admin upload</h3><p>Platforma serverga real MP4 yuklashni ham qo‘llab-quvvatlaydi.</p></article>
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    `;
}


function renderLessonPage(course, video) {
    const savedRecord = getProgressRecord(video.id);
    const courseProgress = state.user ? getCourseProgress(course) : 0;

    return `
        <div class="page-stack">
            <div class="lesson-grid">
                <div class="lesson-main">
                    <section class="panel">
                        <div class="panel-head">
                            <div><span class="eyebrow">${escapeHtml(course.title)}</span><h2>${escapeHtml(video.title)}</h2></div>
                            <button class="ghost-btn" type="button" data-route="/course/${course.id}">Kursga qaytish</button>
                        </div>
                        ${video.video_url ? `
                        <div class="video-shell"><video id="lesson-player" controls playsinline preload="metadata" src="${escapeHtml(video.video_url)}"></video></div>
                        <div class="action-row" style="margin-top:18px">
                            <button id="save-progress-btn" class="primary-btn" type="button">Save Progress</button>
                            ${state.user ? `<button id="complete-video-btn" class="soft-btn" type="button">Tugatdim deb belgilash</button>` : `<button class="soft-btn" type="button" data-action="open-auth-login">Progressni saqlash uchun login qiling</button>`}
                        </div>` : `
                        <div class="video-shell locked-lesson">
                            <div class="locked-lesson-copy">
                                <strong>Bu dars faqat ro‘yxatdan o‘tganlar uchun</strong>
                                <p>Preview darslarni hamma ko‘ra oladi. Qolgan darslarni ko‘rish uchun login qiling yoki account oching.</p>
                                <div class="action-row">
                                    <button class="primary-btn" type="button" data-action="open-auth-login">Login qilish</button>
                                    <button class="soft-btn" type="button" data-action="open-auth-register">Account ochish</button>
                                </div>
                            </div>
                        </div>`}
                        <div class="summary-grid" style="margin-top:20px">
                            <article class="metric-card"><strong id="lesson-watch-time">${escapeHtml(savedRecord ? formatWatchPosition(savedRecord.watched_time) : "00:00")}</strong><span>Saqlangan joy</span></article>
                            <article class="metric-card"><strong id="lesson-watch-percent">${savedRecord?.completed ? "100%" : "0%"}</strong><span>Joriy video progressi</span></article>
                            <article class="metric-card"><strong id="course-progress-label">${state.user ? `${courseProgress}%` : "Guest"}</strong><span>Kurs bo‘yicha progress</span></article>
                            <article class="metric-card"><strong>${escapeHtml(formatDuration(video.duration))}</strong><span>Dars davomiyligi</span></article>
                        </div>
                        <div class="panel" style="padding:20px; margin-top:20px;">
                            <div class="badge-row">
                                <span class="badge">${escapeHtml(course.category)}</span>
                                <span class="badge">${escapeHtml(course.level)}</span>
                                ${video.is_preview ? `<span class="badge">Preview</span>` : ""}
                            </div>
                            <p class="panel-copy" style="margin-top:14px">${escapeHtml(video.description || "Bu dars orqali mavzuning amaliy asoslari ko‘rib chiqiladi.")}</p>
                            <p class="helper">Agar demo video ochilmasa, admin panel orqali local MP4 yuklab, serverdagi fayl bilan almashtirishingiz mumkin.</p>
                        </div>
                    </section>
                </div>

                <aside class="lesson-side">
                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Curriculum</span><h2>Kurs darslari</h2></div>
                        </div>
                        <div class="curriculum-list">
                            ${course.videos.map((item) => `
                                <button type="button" class="curriculum-link ${item.id === video.id ? "active" : ""}" data-route="/course/${course.id}/video/${item.id}">
                                    <strong>${escapeHtml(item.position)}. ${escapeHtml(item.title)}</strong>
                                    <span class="helper">${escapeHtml(getProgressRecord(item.id)?.completed ? "Tugatilgan" : getProgressRecord(item.id)?.watched_time ? `${formatWatchPosition(getProgressRecord(item.id).watched_time)} gacha ko‘rilgan` : item.locked ? `${formatDuration(item.duration)} • login kerak` : formatDuration(item.duration))}</span>
                                </button>
                            `).join("")}
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    `;
}


function courseAdminItemMarkup(course) {
    const detail = state.courseDetails[course.id] || course;
    return `
        <article class="course-admin-item">
            <div class="course-card-header">
                <div>
                    <h4>${escapeHtml(course.title)}</h4>
                    <p class="helper">${escapeHtml(course.category)} • ${escapeHtml(course.video_count)} video • ${escapeHtml(course.enrollment_count)} o‘quvchi</p>
                </div>
                <button class="danger-btn" type="button" data-delete-course="${course.id}">Kursni o‘chirish</button>
            </div>
            <div class="lesson-sidebar-list" style="margin-top:12px">
                ${(detail.videos || []).map((video) => `
                    <div class="inline-form">
                        <span class="helper">${escapeHtml(video.position)}. ${escapeHtml(video.title)}</span>
                        <button class="soft-btn" type="button" data-route="/course/${course.id}/video/${video.id}">Ko‘rish</button>
                        <button class="danger-btn" type="button" data-delete-video="${video.id}">Videoni o‘chirish</button>
                    </div>
                `).join("") || `<p class="helper">Hali video yo‘q.</p>`}
            </div>
        </article>
    `;
}


function userAdminItemMarkup(user) {
    return `
        <article class="user-item">
            <h4>${escapeHtml(user.full_name)}</h4>
            <p class="helper">${escapeHtml(user.email)}</p>
            <form class="user-role-form user-role-row" data-user-id="${user.id}" style="margin-top:12px">
                <select name="role">
                    <option value="student" ${user.role === "student" ? "selected" : ""}>student</option>
                    <option value="admin" ${user.role === "admin" ? "selected" : ""}>admin</option>
                </select>
                <button class="soft-btn" type="submit">Rolni saqlash</button>
            </form>
        </article>
    `;
}


function renderAdminPage() {
    if (!state.user || state.user.role !== "admin") {
        return renderErrorView("Bu sahifa faqat adminlar uchun.");
    }

    const overview = state.adminOverview || { users: 0, courses: 0, videos: 0, admins: 0 };

    return `
        <div class="page-stack">
            <div class="admin-grid">
                <div class="admin-stack">
                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Admin panel</span><h1>EViD boshqaruv markazi</h1></div>
                            <p>Kurslar yaratish, video upload qilish va user rollarini boshqarish shu yerda.</p>
                        </div>
                        <div class="summary-grid">
                            <article class="stat-card"><strong>${escapeHtml(overview.users)}</strong><span>Foydalanuvchilar</span></article>
                            <article class="stat-card"><strong>${escapeHtml(overview.courses)}</strong><span>Kurslar</span></article>
                            <article class="stat-card"><strong>${escapeHtml(overview.videos)}</strong><span>Videolar</span></article>
                            <article class="stat-card"><strong>${escapeHtml(overview.admins)}</strong><span>Adminlar</span></article>
                        </div>
                    </section>

                    <section class="panel">
                        <div class="section-title"><div><span class="eyebrow">Create course</span><h2>Yangi kurs qo‘shish</h2></div></div>
                        <form id="course-create-form" class="form-grid">
                            <label class="field"><span>Kurs nomi</span><input name="title" required placeholder="Masalan, React Fundamentals"></label>
                            <label class="field"><span>Kategoriya</span><input name="category" required placeholder="Programming"></label>
                            <label class="field full-row"><span>Qisqa tavsif</span><input name="short_description" required placeholder="Kurs kartasida ko‘rinadigan qisqa izoh"></label>
                            <label class="field full-row"><span>Batafsil tavsif</span><textarea name="description" placeholder="Kurs haqida kengroq ma’lumot"></textarea></label>
                            <label class="field"><span>Instructor</span><input name="instructor_name" placeholder="EViD Academy"></label>
                            <label class="field"><span>Level</span><input name="level" placeholder="Boshlang‘ich"></label>
                            <label class="field"><span>Accent color</span><input name="accent_color" value="#0f766e"></label>
                            <label class="field"><span>Soat</span><input name="estimated_hours" type="number" min="1" value="8"></label>
                            <label class="field"><span>Enrollment count</span><input name="enrollment_count" type="number" min="0" value="0"></label>
                            <div class="full-row"><button class="primary-btn" type="submit">Kurs yaratish</button></div>
                        </form>
                    </section>

                    <section class="panel">
                        <div class="section-title">
                            <div><span class="eyebrow">Video upload</span><h2>Kursga video qo‘shish</h2></div>
                            <p>URL berishingiz yoki local MP4 faylni serverga yuklashingiz mumkin.</p>
                        </div>
                        <form id="video-create-form" class="form-grid">
                            <label class="field"><span>Kurs</span><select name="course_id" required>${state.courses.map((course) => `<option value="${course.id}">${escapeHtml(course.title)}</option>`).join("")}</select></label>
                            <label class="field"><span>Video nomi</span><input name="title" required placeholder="Masalan, 1-dars"></label>
                            <label class="field full-row"><span>Tavsif</span><textarea name="description" placeholder="Video haqida qisqa izoh"></textarea></label>
                            <label class="field"><span>Pozitsiya</span><input name="position" type="number" min="1" value="1"></label>
                            <label class="field"><span>Davomiylik (sekund)</span><input name="duration" type="number" min="0" placeholder="Masalan, 540"></label>
                            <label class="field full-row"><span>Video URL</span><input name="video_url" placeholder="https://... yoki bo‘sh qoldiring"></label>
                            <label class="field full-row"><span>Yoki local fayl</span><input name="video_file" type="file" accept=".mp4,.webm,.ogg,.mov"></label>
                            <label class="field"><span>Preview darsmi?</span><select name="is_preview"><option value="false">Yo‘q</option><option value="true">Ha</option></select></label>
                            <div class="full-row"><button class="primary-btn" type="submit">Videoni qo‘shish</button></div>
                        </form>
                    </section>
                </div>

                <div class="admin-stack">
                    <section class="panel">
                        <div class="section-title"><div><span class="eyebrow">Manage courses</span><h2>Mavjud kurslar</h2></div></div>
                        <div class="course-admin-list">${state.courses.map(courseAdminItemMarkup).join("")}</div>
                    </section>

                    <section class="panel">
                        <div class="section-title"><div><span class="eyebrow">Users</span><h2>Foydalanuvchi rollari</h2></div></div>
                        <div class="user-list">${state.adminUsers.map(userAdminItemMarkup).join("")}</div>
                    </section>
                </div>
            </div>
        </div>
    `;
}


function updateLessonMetrics(course, video, player) {
    const fallback = getProgressRecord(video.id);
    const currentTime = Math.floor(player?.currentTime || fallback?.watched_time || 0);
    const duration = Number.isFinite(player?.duration) && player.duration > 0
        ? Math.floor(player.duration)
        : Number(video.duration || 0);
    const percent = duration ? Math.min(100, Math.round((currentTime / duration) * 100)) : fallback?.completed ? 100 : 0;

    const timeEl = document.getElementById("lesson-watch-time");
    const percentEl = document.getElementById("lesson-watch-percent");
    const courseEl = document.getElementById("course-progress-label");

    if (timeEl) {
        timeEl.textContent = formatWatchPosition(currentTime);
    }
    if (percentEl) {
        percentEl.textContent = `${percent}%`;
    }
    if (courseEl && state.user) {
        courseEl.textContent = `${getCourseProgress(course)}%`;
    }
}


async function persistProgress(course, video, player, forceComplete = false, silent = false) {
    if (!state.user) {
        if (!silent) {
            showToast(state.guest ? "Guest modeda progress saqlanmaydi." : "Progressni saqlash uchun login qiling.");
        }
        return;
    }

    const watchedTime = Math.floor(player.currentTime || 0);
    const duration = Number.isFinite(player.duration) && player.duration > 0 ? Math.floor(player.duration) : Number(video.duration || 0);
    const completed = forceComplete || (duration > 0 && watchedTime >= Math.max(duration - 15, Math.floor(duration * 0.95)));

    await api("/api/progress/", {
        method: "POST",
        body: { video_id: video.id, watched_time: watchedTime, completed },
    });

    await loadProgress();
    updateLessonMetrics(course, video, player);
    if (!silent) {
        showToast(completed ? "Progress saqlandi. Dars tugatilgan deb belgilandi." : "Progress saqlandi.");
    }
}


function cleanupPlayer() {
    if (typeof state.playerCleanup === "function") {
        state.playerCleanup();
        state.playerCleanup = null;
    }
}


function bindLessonPage(course, video) {
    const player = document.getElementById("lesson-player");
    if (!player) {
        return;
    }
    const saveButton = document.getElementById("save-progress-btn");
    const completeButton = document.getElementById("complete-video-btn");
    const savedRecord = getProgressRecord(video.id);
    let resumeApplied = false;

    const onLoadedMetadata = () => {
        if (!resumeApplied && savedRecord?.watched_time) {
            const targetTime = Math.min(savedRecord.watched_time, Math.max(0, Math.floor(player.duration || savedRecord.watched_time)));
            if (targetTime > 3) {
                player.currentTime = targetTime;
            }
            resumeApplied = true;
        }
        updateLessonMetrics(course, video, player);
    };

    const onTimeUpdate = () => updateLessonMetrics(course, video, player);
    const onPause = () => state.user && persistProgress(course, video, player, false, true).catch(() => {});
    const onEnded = () => persistProgress(course, video, player, true, true).catch(() => {});
    const onVisibilityChange = () => {
        if (document.visibilityState === "hidden" && state.user) {
            persistProgress(course, video, player, false, true).catch(() => {});
        }
    };

    player.addEventListener("loadedmetadata", onLoadedMetadata);
    player.addEventListener("timeupdate", onTimeUpdate);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onEnded);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (player.readyState >= 1) {
        onLoadedMetadata();
    }

    if (saveButton) {
        saveButton.addEventListener("click", () => {
            persistProgress(course, video, player, false, false).catch((error) => showToast(error.message || "Progress saqlanmadi."));
        });
    }

    if (completeButton) {
        completeButton.addEventListener("click", () => {
            persistProgress(course, video, player, true, false).catch((error) => showToast(error.message || "Progress saqlanmadi."));
        });
    }

    state.playerCleanup = () => {
        player.removeEventListener("loadedmetadata", onLoadedMetadata);
        player.removeEventListener("timeupdate", onTimeUpdate);
        player.removeEventListener("pause", onPause);
        player.removeEventListener("ended", onEnded);
        document.removeEventListener("visibilitychange", onVisibilityChange);
    };

    updateLessonMetrics(course, video, player);
}


async function renderRoute() {
    renderTopbar();
    cleanupPlayer();

    const parts = getRouteParts();
    const section = parts[0] || (state.user || state.guest ? "dashboard" : "landing");

    try {
        if (section === "landing") {
            root.innerHTML = renderLanding();
            return;
        }
        if (section === "dashboard") {
            root.innerHTML = state.user || state.guest ? renderDashboard() : renderLanding();
            return;
        }
        if (section === "courses") {
            root.innerHTML = renderCoursesPage();
            return;
        }
        if (section === "course" && parts[1] && !parts[2]) {
            root.innerHTML = renderLoadingView("Kurs yuklanmoqda...");
            const course = await loadCourseDetail(parts[1]);
            root.innerHTML = renderCoursePage(course);
            return;
        }
        if (section === "course" && parts[1] && parts[2] === "video" && parts[3]) {
            root.innerHTML = renderLoadingView("Video sahifasi tayyorlanmoqda...");
            const course = await loadCourseDetail(parts[1]);
            const video = course.videos.find((item) => Number(item.id) === Number(parts[3]));
            if (!video) {
                root.innerHTML = renderErrorView("Video topilmadi.");
                return;
            }
            root.innerHTML = renderLessonPage(course, video);
            bindLessonPage(course, video);
            return;
        }
        if (section === "admin") {
            if (!state.user || state.user.role !== "admin") {
                root.innerHTML = renderErrorView("Admin panel faqat adminlar uchun ochiladi.");
                return;
            }
            root.innerHTML = renderLoadingView("Admin panel yuklanmoqda...");
            await loadAdminData();
            root.innerHTML = renderAdminPage();
            return;
        }
        root.innerHTML = renderErrorView("Sahifa topilmadi.");
    } catch (error) {
        console.error(error);
        root.innerHTML = renderErrorView(error.message || "Sahifani ochishda xatolik yuz berdi.");
    }
}


async function handleAuthSubmit(event) {
    event.preventDefault();
    const formData = new FormData(authForm);
    const payload = {
        email: String(formData.get("email") || "").trim(),
        password: String(formData.get("password") || "").trim(),
    };
    if (state.authMode === "register") {
        payload.full_name = String(formData.get("full_name") || "").trim();
    }

    try {
        const endpoint = state.authMode === "register" ? "/api/auth/register" : "/api/auth/login";
        const response = await api(endpoint, { method: "POST", body: payload, skipAuth: true });
        saveToken(response.access_token);
        state.user = response.user;
        state.guest = false;
        localStorage.removeItem("evid_mode");
        await loadProgress();
        closeAuthModal();
        authForm.reset();
        showToast(state.authMode === "register" ? "Account yaratildi. Xush kelibsiz!" : "Muvaffaqiyatli login qilindi.");
        setRoute(state.user.role === "admin" ? "/admin" : "/dashboard");
    } catch (error) {
        showToast(error.message || "Login/Register amalga oshmadi.");
    }
}


async function quickLogin(email, password) {
    try {
        const response = await api("/api/auth/login", { method: "POST", body: { email, password }, skipAuth: true });
        saveToken(response.access_token);
        state.user = response.user;
        state.guest = false;
        localStorage.removeItem("evid_mode");
        await loadProgress();
        closeAuthModal();
        showToast(`${response.user.full_name} sifatida kirildi.`);
        setRoute(response.user.role === "admin" ? "/admin" : "/dashboard");
    } catch (error) {
        showToast(error.message || "Demo login ishlamadi.");
    }
}


async function handleAction(action) {
    if (action === "open-auth-login") return openAuthModal("login");
    if (action === "open-auth-register") return openAuthModal("register");
    if (action === "enter-guest") return activateGuestMode();
    if (action === "leave-guest") {
        clearSession(true);
        return setRoute("/landing");
    }
    if (action === "logout") {
        clearSession(false);
        return setRoute("/landing");
    }
    if (action === "quick-login-demo-student" && state.demoMode) return quickLogin("demo@evid.uz", "demo12345");
    if (action === "quick-login-demo-admin" && state.demoMode) return quickLogin("admin@evid.uz", "admin12345");
}


async function handleDynamicSubmit(event) {
    const form = event.target;
    if (form.id === "course-create-form") {
        event.preventDefault();
        const data = new FormData(form);
        try {
            await api("/api/admin/courses", {
                method: "POST",
                body: {
                    title: String(data.get("title") || "").trim(),
                    category: String(data.get("category") || "").trim(),
                    short_description: String(data.get("short_description") || "").trim(),
                    description: String(data.get("description") || "").trim() || null,
                    instructor_name: String(data.get("instructor_name") || "").trim() || "EViD Academy",
                    level: String(data.get("level") || "").trim() || "Boshlang‘ich",
                    accent_color: String(data.get("accent_color") || "").trim() || "#0f766e",
                    estimated_hours: Number(data.get("estimated_hours") || 1),
                    enrollment_count: Number(data.get("enrollment_count") || 0),
                },
            });
            form.reset();
            await loadCourses(true);
            state.courseDetails = {};
            await loadAdminData();
            showToast("Yangi kurs yaratildi.");
            renderRoute();
        } catch (error) {
            showToast(error.message || "Kurs yaratilmadi.");
        }
        return;
    }

    if (form.id === "video-create-form") {
        event.preventDefault();
        const data = new FormData(form);
        const selectedFile = data.get("video_file");
        const isPreview = String(data.get("is_preview") || "false") === "true";
        const courseId = Number(data.get("course_id") || 0);
        const title = String(data.get("title") || "").trim();

        try {
            if (selectedFile && selectedFile.size > 0) {
                const uploadData = new FormData();
                uploadData.append("course_id", String(courseId));
                uploadData.append("title", title);
                uploadData.append("description", String(data.get("description") || "").trim());
                uploadData.append("position", String(data.get("position") || 1));
                uploadData.append("is_preview", String(isPreview));
                uploadData.append("video_file", selectedFile);
                if (String(data.get("duration") || "").trim()) {
                    uploadData.append("duration", String(data.get("duration") || "").trim());
                }
                await api("/api/admin/videos/upload", { method: "POST", body: uploadData });
            } else {
                const videoUrl = String(data.get("video_url") || "").trim();
                if (!videoUrl) {
                    throw new Error("Video URL kiriting yoki local fayl tanlang.");
                }
                await api("/api/admin/videos", {
                    method: "POST",
                    body: {
                        course_id: courseId,
                        title,
                        description: String(data.get("description") || "").trim() || null,
                        video_url: videoUrl,
                        duration: data.get("duration") ? Number(data.get("duration")) : null,
                        position: Number(data.get("position") || 1),
                        is_preview: isPreview,
                    },
                });
            }
            form.reset();
            await loadCourses(true);
            state.courseDetails = {};
            await loadAdminData();
            showToast("Video muvaffaqiyatli qo‘shildi.");
            renderRoute();
        } catch (error) {
            showToast(error.message || "Video qo‘shilmadi.");
        }
        return;
    }

    if (form.classList.contains("user-role-form")) {
        event.preventDefault();
        const userId = Number(form.dataset.userId || 0);
        const data = new FormData(form);
        try {
            await api(`/api/admin/users/${userId}`, { method: "PUT", body: { role: String(data.get("role") || "").trim() } });
            await loadAdminData();
            showToast("User roli yangilandi.");
            renderRoute();
        } catch (error) {
            showToast(error.message || "Rol yangilanmadi.");
        }
    }
}


async function handleDeleteCourse(courseId) {
    if (!window.confirm("Kursni o‘chirishni tasdiqlaysizmi? Kursdagi videolar ham o‘chadi.")) return;
    try {
        await api(`/api/admin/courses/${courseId}`, { method: "DELETE" });
        await loadCourses(true);
        state.courseDetails = {};
        await loadAdminData();
        showToast("Kurs o‘chirildi.");
        renderRoute();
    } catch (error) {
        showToast(error.message || "Kurs o‘chirilmadi.");
    }
}


async function handleDeleteVideo(videoId) {
    if (!window.confirm("Videoni o‘chirishni tasdiqlaysizmi?")) return;
    try {
        await api(`/api/admin/videos/${videoId}`, { method: "DELETE" });
        await loadCourses(true);
        state.courseDetails = {};
        await loadAdminData();
        showToast("Video o‘chirildi.");
        renderRoute();
    } catch (error) {
        showToast(error.message || "Video o‘chirilmadi.");
    }
}


function bindGlobalEvents() {
    document.getElementById("brand-link").addEventListener("click", () => setRoute(state.user || state.guest ? "/dashboard" : "/landing"));
    authForm.addEventListener("submit", handleAuthSubmit);
    document.addEventListener("submit", handleDynamicSubmit);
    window.addEventListener("hashchange", renderRoute);

    document.body.addEventListener("click", async (event) => {
        const routeTarget = event.target.closest("[data-route]");
        if (routeTarget) return setRoute(routeTarget.dataset.route);

        const tabTarget = event.target.closest("[data-auth-tab]");
        if (tabTarget) {
            state.authMode = tabTarget.dataset.authTab;
            return syncAuthModal();
        }

        const actionTarget = event.target.closest("[data-action]");
        if (actionTarget) return handleAction(actionTarget.dataset.action);

        const deleteCourseTarget = event.target.closest("[data-delete-course]");
        if (deleteCourseTarget) return handleDeleteCourse(deleteCourseTarget.dataset.deleteCourse);

        const deleteVideoTarget = event.target.closest("[data-delete-video]");
        if (deleteVideoTarget) return handleDeleteVideo(deleteVideoTarget.dataset.deleteVideo);

        if (event.target.closest("[data-close-modal]") || event.target.id === "close-auth-modal") {
            closeAuthModal();
        }
    });
}


async function loadServerMeta() {
    try {
        const meta = await api("/api/meta", { skipAuth: true });
        state.demoMode = Boolean(meta?.demo_mode);
    } catch (_) {
        state.demoMode = false;
    }
    document.querySelectorAll("[data-demo-only]").forEach((element) => {
        element.classList.toggle("hidden", !state.demoMode);
    });
}


async function boot() {
    bindGlobalEvents();
    syncAuthModal();
    renderTopbar();
    root.innerHTML = renderLoadingView();
    try {
        await loadServerMeta();
        await loadCourses();
        if (state.token) {
            await hydrateSession();
        }
        await renderRoute();
    } catch (error) {
        console.error(error);
        root.innerHTML = renderErrorView(error.message || "Ilova yuklanmadi.");
    }
}


boot();
