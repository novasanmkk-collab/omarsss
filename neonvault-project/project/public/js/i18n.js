/* i18n.js — bilingual (AR/EN) dictionary + instant RTL/LTR switching */

const I18N = {
  ar: {
    brand: "نيون فولت",
    lang_ar: "عربي",
    lang_en: "EN",

    // client — order form
    order_eyebrow: "طلب جديد",
    order_title: "اطلب باقتك الآن",
    order_sub: "املأ البيانات التالية وسيتم مراجعة طلبك من فريقنا خلال لحظات.",
    label_order_number: "رقم الطلب",
    label_package: "اختر الباقة",
    label_contact: "رقم التواصل أو البريد الإلكتروني",
    submit_btn: "إرسال الطلب",
    err_fill_fields: "يرجى تعبئة جميع الحقول",
    err_select_package: "يرجى اختيار الباقة",
    err_generic: "حدث خطأ، حاول مرة أخرى",

    // waiting screen
    wait_text: "تم الإرسال.. بانتظار الرد",
    wait_sub: "سيتم تحديث الصفحة تلقائيًا فور اتخاذ القرار، لا داعي لإعادة التحميل.",
    wait_order_label: "رقم الطلب",

    // result — approved
    approved_title: "تم قبول طلبك",
    approved_sub: "إليك بيانات حسابك، احتفظ بها في مكان آمن.",
    account_username: "اسم المستخدم",
    account_password: "كلمة المرور",
    copy_btn: "نسخ البيانات",
    copied_toast: "تم نسخ البيانات",

    // result — rejected
    rejected_title: "تم رفض الطلب",
    rejected_sub: "نأسف، يرجى التواصل معنا للمزيد من التفاصيل.",

    new_order_btn: "إرسال طلب جديد",
    footer_note: "جميع الحقوق محفوظة",

    // package labels
    pkg_100: "100 سكن",
    pkg_200: "200 سكن",
    pkg_300: "300 سكن",
    pkg_1000: "1000 سكن",

    // admin — login
    admin_login_eyebrow: "دخول مصرّح",
    admin_login_title: "لوحة تحكم الأدمن",
    admin_login_sub: "أدخل كلمة المرور للوصول إلى لوحة الطلبات.",
    label_password: "كلمة المرور",
    login_btn: "دخول",
    err_wrong_password: "كلمة المرور غير صحيحة",

    // admin — board
    logout_btn: "تسجيل الخروج",
    col_pending: "قيد الانتظار",
    col_approved: "مقبولة",
    col_rejected: "مرفوضة",
    accept_btn: "قبول",
    reject_btn: "رفض",
    no_orders: "لا توجد طلبات هنا حاليًا",
    stock_label: "المتوفر",
    out_of_stock_toast: "لا يوجد رصيد حسابات متاح لهذه الباقة",
    already_decided_toast: "تم اتخاذ قرار بشأن هذا الطلب مسبقًا",
    accepted_toast: "تم قبول الطلب وتسليم الحساب",
    rejected_toast: "تم رفض الطلب",
    connection_error_toast: "تعذّر الاتصال بالخادم",
  },

  en: {
    brand: "NeonVault",
    lang_ar: "AR",
    lang_en: "English",

    order_eyebrow: "New Request",
    order_title: "Order Your Package",
    order_sub: "Fill in the details below and our team will review your order in moments.",
    label_order_number: "Order Number",
    label_package: "Choose Package",
    label_contact: "Contact Number or Email",
    submit_btn: "Submit Order",
    err_fill_fields: "Please fill in all fields",
    err_select_package: "Please choose a package",
    err_generic: "Something went wrong, please try again",

    wait_text: "Sent.. awaiting response",
    wait_sub: "This page updates automatically once a decision is made — no need to refresh.",
    wait_order_label: "Order Number",

    approved_title: "Your Order Was Approved",
    approved_sub: "Here are your account details — keep them somewhere safe.",
    account_username: "Username",
    account_password: "Password",
    copy_btn: "Copy Details",
    copied_toast: "Details copied",

    rejected_title: "Order Rejected",
    rejected_sub: "Sorry, please contact us for more details.",

    new_order_btn: "Submit New Order",
    footer_note: "All rights reserved",

    pkg_100: "100 Skins",
    pkg_200: "200 Skins",
    pkg_300: "300 Skins",
    pkg_1000: "1000 Skins",

    admin_login_eyebrow: "Authorized Access",
    admin_login_title: "Admin Control Panel",
    admin_login_sub: "Enter the password to reach the orders board.",
    label_password: "Password",
    login_btn: "Login",
    err_wrong_password: "Incorrect password",

    logout_btn: "Log Out",
    col_pending: "Pending",
    col_approved: "Approved",
    col_rejected: "Rejected",
    accept_btn: "Accept",
    reject_btn: "Reject",
    no_orders: "No orders here right now",
    stock_label: "In stock",
    out_of_stock_toast: "No accounts available for this package",
    already_decided_toast: "This order was already decided",
    accepted_toast: "Order approved and account delivered",
    rejected_toast: "Order rejected",
    connection_error_toast: "Could not reach the server",
  },
};

function applyI18n(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const val = I18N[lang][key];
    if (val !== undefined) el.textContent = val;
  });

  document.querySelectorAll(".lang-toggle button").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === lang);
  });

  try {
    localStorage.setItem("nv_lang", lang);
  } catch (e) {
    /* storage unavailable — non-fatal */
  }

  document.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
}

function initI18n(defaultLang) {
  let saved = null;
  try {
    saved = localStorage.getItem("nv_lang");
  } catch (e) {
    /* ignore */
  }
  const lang = saved || defaultLang || "ar";
  applyI18n(lang);

  document.querySelectorAll(".lang-toggle button").forEach((b) => {
    b.addEventListener("click", () => applyI18n(b.dataset.lang));
  });
}

function t(key) {
  const lang = document.documentElement.lang || "ar";
  return (I18N[lang] && I18N[lang][key]) || key;
}
