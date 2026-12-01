const $ = (id) => document.getElementById(id);
const FORMS = ["login", "register", "forgot", "newpass"];
let recovering = location.hash.includes("type=recovery");

/* ---------- Affichage général ---------- */
function show(name) {
  FORMS.forEach((n) => ($("form-" + n).hidden = n !== name));
  $("tab-login").classList.toggle("on", name === "login");
  $("tab-register").classList.toggle("on", name === "register");
  $("tabs").hidden = name === "forgot" || name === "newpass";
  msg("");
  if (name === "register") showStep(step);
}

function msg(text, type = "error") {
  const m = $("msg");
  m.textContent = text;
  m.className = "msg " + type;
  m.hidden = !text;
}

function errText(e) {
  const t = (e && e.message) || "";
  if (t.includes("Invalid login credentials")) return "Email ou mot de passe incorrect.";
  if (t.includes("Email not confirmed")) return "Veuillez d'abord confirmer votre email.";
  if (t.includes("already registered")) return "Cette adresse e-mail est déjà utilisée. Connectez-vous.";
  if (t.includes("Database error saving new user")) {
    return "Inscription impossible : vérifiez votre numéro de téléphone et les informations de votre boutique ou de votre établissement.";
  }
  if (t.includes("at least") || t.includes("Password should")) return "Le mot de passe est trop court (8 caractères minimum).";
  if (t.includes("rate limit")) return "Trop de tentatives. Réessayez dans quelques minutes.";
  console.error(e);
  return "Une erreur est survenue. Réessayez.";
}

async function run(btn, fn) {
  btn.disabled = true;
  try { await fn(); } catch (e) { msg(errText(e)); }
  btn.disabled = false;
}

/* ---------- Inscription en étapes ---------- */
const HIDDEN_CATS = { "immobilier": 1, "hebergement": 1, "emploi-stages": 1, "evenements": 1 };
const PRO_TYPES = {
  residence: [["maison", "Maison à louer"], ["appartement", "Appartement"], ["studio", "Studio"], ["autre_logement", "Autre logement"]],
  hotel: [["hotel", "Hôtel"], ["auberge", "Auberge"], ["autre_hebergement", "Autre établissement d'hébergement"]]
};

const reg = $("form-register");
let step = 1;
let submitting = false;

/* Photos choisies (déjà réduites), envoyées après la création du compte */
const photos = { avatar: null, logo: null, main: null };
const photoUrls = { avatar: null, logo: null, main: null };

function setPhoto(key, blob) {
  if (photoUrls[key]) URL.revokeObjectURL(photoUrls[key]);
  photos[key] = blob;
  photoUrls[key] = URL.createObjectURL(blob);
  const prev = $("prev-" + key);
  prev.textContent = "";
  const img = document.createElement("img");
  img.src = photoUrls[key];
  img.alt = "Aperçu de la photo";
  prev.appendChild(img);
  reg.querySelector('[data-remove="' + key + '"]').hidden = false;
}

function clearPhoto(key) {
  if (photoUrls[key]) URL.revokeObjectURL(photoUrls[key]);
  photos[key] = null;
  photoUrls[key] = null;
  const prev = $("prev-" + key);
  prev.textContent = "";
  const s = document.createElement("span");
  s.textContent = "Aucune photo";
  prev.appendChild(s);
  reg.querySelector('[data-remove="' + key + '"]').hidden = true;
  $("photo-" + key).value = "";
}

async function pickPhoto(input) {
  const key = input.dataset.photo;
  const file = input.files && input.files[0];
  if (!file) { clearPhoto(key); return; }
  try {
    setErr(input.id, "");
    setPhoto(key, await MBPhotos.prepare(file));
  } catch (e) {
    clearPhoto(key);
    setErr(input.id, e.message || "Image non valide.");
  }
}

async function uploadPhotos(uid, type) {
  const avatarUrl = await MBPhotos.upload("avatars", uid, photos.avatar, "profil");
  let r = await sb.from("profiles").update({ avatar_url: avatarUrl }).eq("id", uid);
  if (r.error) throw r.error;
  if (type === "seller") {
    const logoUrl = await MBPhotos.upload("shops", uid, photos.logo, "logo");
    r = await sb.from("shops").update({ logo_url: logoUrl }).eq("owner_id", uid);
    if (r.error) throw r.error;
  }
  if (type === "professional") {
    const mainUrl = await MBPhotos.upload("establishments", uid, photos.main, "principale");
    r = await sb.from("professional_profiles").update({ main_photo_url: mainUrl }).eq("owner_id", uid);
    if (r.error) throw r.error;
  }
}

function accountType() { return reg.querySelector('input[name="account_type"]:checked').value; }
function totalSteps() { return accountType() === "buyer" ? 2 : 3; }
function proActivity() {
  const r = reg.querySelector('input[name="pro_activity"]:checked');
  return r ? r.value : "";
}

/* Numéro ivoirien : 10 chiffres, avec ou sans l'indicatif 225. Même règle que la base de données. */
function normPhone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 15 && d.indexOf("00225") === 0) d = d.slice(5);
  else if (d.length === 13 && d.indexOf("225") === 0) d = d.slice(3);
  return d.length === 10 ? "+225" + d : null;
}

function setErr(id, text) {
  const el = $(id);
  const err = $("err-" + id);
  if (text) {
    err.textContent = text;
    err.hidden = false;
    el.setAttribute("aria-invalid", "true");
    el.setAttribute("aria-describedby", "err-" + id);
  } else {
    err.textContent = "";
    err.hidden = true;
    el.removeAttribute("aria-invalid");
    el.removeAttribute("aria-describedby");
  }
  return !text;
}

function updateNextLabel() {
  $("wiz-next").textContent = step < totalSteps() ? "Continuer" : "Créer mon compte";
}

function showStep(n) {
  step = n;
  const total = totalSteps();
  const type = accountType();
  reg.querySelectorAll("[data-step]").forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
  $("block-seller").hidden = type !== "seller";
  $("block-pro").hidden = type !== "professional";
  $("step3-title").textContent = type === "professional" ? "Votre établissement" : "Votre boutique";
  Array.from($("wiz-bars").children).forEach((b, i) => {
    b.hidden = i >= total;
    b.classList.toggle("on", i < n);
  });
  $("wiz-count").textContent = "Étape " + n + " sur " + total;
  updateNextLabel();
  $("wiz-back").hidden = n === 1;
  const title = reg.querySelector('[data-step="' + n + '"] .wiz-title');
  if (title) title.focus({ preventScroll: true });
}

function validateStep(n) {
  let ok = true;
  let first = null;
  function chk(id, cond, text) {
    const good = setErr(id, cond ? "" : text);
    if (!good) { ok = false; if (!first) first = $(id); }
  }

  if (n === 2) {
    chk("photo-avatar", photos.avatar !== null, "Ajoutez votre photo de profil.");
    const name = $("reg-name").value.trim();
    chk("reg-name", name.length >= 2 && name.length <= 100, "Entrez votre nom complet (2 caractères minimum).");
    const email = $("reg-email").value.trim();
    chk("reg-email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Entrez une adresse e-mail valide, par exemple nom@exemple.com.");
    chk("reg-phone", normPhone($("reg-phone").value) !== null, "Entrez un numéro de 10 chiffres.");
    if (!$("reg-same").checked) {
      chk("reg-wa", normPhone($("reg-wa").value) !== null, "Entrez un numéro WhatsApp de 10 chiffres.");
    } else {
      setErr("reg-wa", "");
    }
    const city = $("reg-city").value.trim();
    chk("reg-city", city.length >= 2 && city.length <= 80, "Entrez votre ville.");
    const q = $("reg-quartier").value.trim();
    chk("reg-quartier", q.length >= 2 && q.length <= 80, "Entrez votre quartier.");
    const pw = $("reg-password").value;
    chk("reg-password", pw.length >= 8, "Le mot de passe doit contenir au moins 8 caractères.");
    chk("reg-password2", pw === $("reg-password2").value && pw.length > 0, "Les deux mots de passe ne sont pas identiques.");
  }

  if (n === 3 && accountType() === "seller") {
    chk("photo-logo", photos.logo !== null, "Ajoutez le logo ou une photo de votre boutique.");
    const sn = $("shop-name").value.trim();
    chk("shop-name", sn.length >= 2 && sn.length <= 80, "Entrez le nom de votre boutique (2 caractères minimum).");
    chk("shop-category", $("shop-category").value !== "", "Choisissez une catégorie principale.");
    chk("shop-desc", $("shop-desc").value.length <= 1000, "La description est trop longue (1000 caractères maximum).");
  }

  if (n === 3 && accountType() === "professional") {
    chk("photo-main", photos.main !== null, "Ajoutez la photo principale de votre établissement.");
    chk("pro-activity-group", proActivity() !== "", "Choisissez votre activité.");
    chk("pro-type", $("pro-type").value !== "", "Choisissez un type.");
    const pn = $("pro-name").value.trim();
    chk("pro-name", pn.length >= 2 && pn.length <= 100, "Entrez le nom commercial (2 caractères minimum).");
    const pa = $("pro-address").value.trim();
    chk("pro-address", pa.length >= 3 && pa.length <= 200, "Entrez l'adresse ou la localisation.");
    chk("pro-desc", $("pro-desc").value.length <= 2000, "La description est trop longue (2000 caractères maximum).");
  }

  if (first && first.focus) first.focus();
  return ok;
}

function fillProTypes() {
  const sel = $("pro-type");
  const list = PRO_TYPES[proActivity()] || [];
  sel.textContent = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = list.length ? "Choisissez un type" : "Choisissez d'abord votre activité";
  sel.appendChild(first);
  list.forEach((t) => {
    const o = document.createElement("option");
    o.value = t[0];
    o.textContent = t[1];
    sel.appendChild(o);
  });
}

async function loadCategories() {
  const sel = $("shop-category");
  try {
    const res = await sb.from("categories").select("id,slug,name,sort_order")
      .eq("is_active", true).order("sort_order");
    if (res.error) throw res.error;
    sel.textContent = "";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = "Choisissez une catégorie";
    sel.appendChild(first);
    (res.data || []).filter((c) => !HIDDEN_CATS[c.slug]).forEach((c) => {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = c.name;
      sel.appendChild(o);
    });
  } catch (e) {
    console.error(e);
    sel.textContent = "";
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "Catégories indisponibles, réessayez plus tard";
    sel.appendChild(o);
  }
}

function markChoices(name) {
  reg.querySelectorAll('input[name="' + name + '"]').forEach((r) => {
    r.closest(".choice").classList.toggle("sel", r.checked);
  });
}

reg.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.name === "account_type") { markChoices("account_type"); showStep(step); }
  if (t.name === "pro_activity") { markChoices("pro_activity"); fillProTypes(); setErr("pro-activity-group", ""); }
  if (t.type === "file" && t.dataset.photo) pickPhoto(t);
  if (t.id === "reg-same") $("wa-wrap").hidden = t.checked;
  if (t.id === "reg-show") {
    $("reg-password").type = t.checked ? "text" : "password";
    $("reg-password2").type = t.checked ? "text" : "password";
  }
});

reg.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-remove]");
  if (b) clearPhoto(b.dataset.remove);
});

$("wiz-back").addEventListener("click", () => { if (step > 1) showStep(step - 1); });
$("reg-to-login").addEventListener("click", () => show("login"));

reg.addEventListener("submit", (ev) => {
  ev.preventDefault();
  if (submitting) return;
  if (!validateStep(step)) return;
  if (step < totalSteps()) { showStep(step + 1); return; }
  submitting = true;
  run($("wiz-next"), async () => {
    const type = accountType();
    const phone = normPhone($("reg-phone").value);
    const wa = $("reg-same").checked ? phone : normPhone($("reg-wa").value);
    const data = {
      account_type: type,
      full_name: $("reg-name").value.trim(),
      phone: phone,
      whatsapp: wa,
      city: $("reg-city").value.trim(),
      quartier: $("reg-quartier").value.trim()
    };
    if (type === "seller") {
      data.shop_name = $("shop-name").value.trim();
      data.shop_category = $("shop-category").value;
      data.shop_description = $("shop-desc").value.trim();
    }
    if (type === "professional") {
      data.pro_activity = proActivity();
      data.pro_type = $("pro-type").value;
      data.pro_name = $("pro-name").value.trim();
      data.pro_address = $("pro-address").value.trim();
      data.pro_description = $("pro-desc").value.trim();
    }
    const res = await sb.auth.signUp({
      email: $("reg-email").value.trim(),
      password: $("reg-password").value,
      options: { data: data, emailRedirectTo: new URL("account.html", location.href).href }
    });
    if (res.error) throw res.error;
    if (res.data.user && res.data.user.identities && res.data.user.identities.length === 0) {
      msg("Cette adresse e-mail est déjà utilisée. Connectez-vous.");
      return;
    }
    if (res.data.session) {
      $("wiz-next").textContent = "Envoi des photos…";
      try {
        await uploadPhotos(res.data.user.id, type);
        location.href = "account.html";
      } catch (e) {
        console.error(e);
        msg("Votre compte est créé, mais l'envoi d'une photo a échoué. Vous pourrez la rajouter depuis Mon compte.");
        setTimeout(() => { location.href = "account.html?photo=manquante"; }, 4000);
      }
      return;
    }
    msg("Compte créé. Vérifiez votre email pour confirmer votre inscription, puis connectez-vous pour ajouter vos photos.", "ok");
  }).finally(() => { submitting = false; updateNextLabel(); });
});

/* ---------- Connexion, mot de passe oublié, nouveau mot de passe ---------- */
$("form-login").addEventListener("submit", (ev) => {
  ev.preventDefault();
  run(ev.submitter, async () => {
    const { error } = await sb.auth.signInWithPassword({
      email: $("login-email").value.trim(),
      password: $("login-password").value,
    });
    if (error) throw error;
    location.href = "account.html";
  });
});

$("form-forgot").addEventListener("submit", (ev) => {
  ev.preventDefault();
  run(ev.submitter, async () => {
    const { error } = await sb.auth.resetPasswordForEmail($("forgot-email").value.trim(), {
      redirectTo: new URL("auth.html", location.href).href,
    });
    if (error) throw error;
    msg("Si cette adresse existe, un lien de réinitialisation vient d'être envoyé.", "ok");
  });
});

$("form-newpass").addEventListener("submit", (ev) => {
  ev.preventDefault();
  run(ev.submitter, async () => {
    const { error } = await sb.auth.updateUser({ password: $("new-password").value });
    if (error) throw error;
    location.href = "account.html";
  });
});

$("tab-login").onclick = () => show("login");
$("tab-register").onclick = () => show("register");
$("to-forgot").onclick = () => show("forgot");
$("back-login").onclick = () => show("login");

sb.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") { recovering = true; show("newpass"); }
});

/* Un clic sur « Inscription » (en-tête, menu) alors qu'on est déjà sur cette page */
window.addEventListener("hashchange", () => {
  if (location.hash === "#inscription") show("register");
});

/* ---------- Démarrage ---------- */
loadCategories();
(async () => {
  if (recovering) return show("newpass");
  const { data } = await sb.auth.getSession();
  if (data.session) { location.href = "account.html"; return; }
  if (location.hash === "#inscription") show("register");
})();
