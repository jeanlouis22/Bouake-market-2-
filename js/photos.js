/* Photos : vérification, réduction automatique et envoi vers le stockage. */
(function () {
  var OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var MAX_SOURCE = 20 * 1024 * 1024; /* photo d'origine : 20 Mo */
  var MAX_OUT = 5 * 1024 * 1024;     /* limite du stockage : 5 Mo */
  var MAX_SIDE = 1280;               /* plus grand côté après réduction */
  var MIN_SIDE = 100;

  function fail(text) { throw new Error(text); }

  async function decode(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { /* essai suivant */ }
      try { return await createImageBitmap(file); } catch (e) { /* essai suivant */ }
    }
    return await new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("illisible")); };
      im.src = url;
    });
  }

  /* Vérifie le format et la taille, réduit l'image et renvoie un fichier JPEG prêt à envoyer. */
  async function prepare(file) {
    if (!file) fail("Choisissez une image.");
    if (OK_TYPES.indexOf(file.type) === -1) fail("Format non accepté. Utilisez une image JPG, PNG ou WebP.");
    if (file.size > MAX_SOURCE) fail("Cette image est trop lourde (20 Mo maximum).");
    var img;
    try { img = await decode(file); } catch (e) { fail("Impossible de lire cette image. Essayez-en une autre."); }
    var w = img.width || img.naturalWidth;
    var h = img.height || img.naturalHeight;
    if (!w || !h) fail("Impossible de lire cette image. Essayez-en une autre.");
    if (w < MIN_SIDE || h < MIN_SIDE) fail("Cette image est trop petite (" + MIN_SIDE + " pixels minimum de chaque côté).");
    var scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    var cw = Math.round(w * scale);
    var ch = Math.round(h * scale);
    var canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    if (img.close) img.close();
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/jpeg", 0.85); });
    if (!blob) fail("Impossible de préparer cette image. Essayez-en une autre.");
    if (blob.size > MAX_OUT) fail("Cette image reste trop lourde après réduction. Choisissez-en une autre.");
    return blob;
  }

  /* Envoie le fichier dans le dossier de l'utilisateur et renvoie son adresse publique. */
  async function upload(bucket, uid, blob, prefix) {
    var path = uid + "/" + prefix + "-" + Date.now() + ".jpg";
    var r = await sb.storage.from(bucket).upload(path, blob, {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: false
    });
    if (r.error) throw r.error;
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  window.MBPhotos = { prepare: prepare, upload: upload };
})();
