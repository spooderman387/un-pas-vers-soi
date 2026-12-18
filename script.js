const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Barre du haut et menu mobile ---------- */
/* Chaque partie ne se lance que si elle existe sur la page (accueil ou mentions légales) */
if (document.querySelector('.barre .menu')) {
  const barre = document.querySelector('.barre');
  const menu = barre.querySelector('.menu');
  const nav = barre.querySelector('nav');
  const poser = () => barre.classList.toggle('posee', scrollY > 40 || nav.classList.contains('ouvert'));
  const ouvrir = (oui) => {
    nav.classList.toggle('ouvert', oui);
    menu.setAttribute('aria-expanded', oui);
    poser();
  };
  menu.addEventListener('click', () => ouvrir(!nav.classList.contains('ouvert')));
  nav.addEventListener('click', (e) => e.target.closest('a') && ouvrir(false));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('ouvert')) { ouvrir(false); menu.focus(); }
  });
  addEventListener('scroll', poser, { passive: true });
  poser();
}

/* ---------- L'eau de l'accueil : des ondes sous le curseur ---------- */
function eau() {
  const zone = document.querySelector('.accueil');
  const photo = zone.querySelector('img');
  const toile = zone.querySelector('canvas');
  const gl = toile.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return;

  const MAX = 12, DUREE = 4.5;
  const sommet = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const couleur = `
    precision highp float;
    uniform vec2 taille, image, cadrage;
    uniform vec3 gouttes[${MAX}];
    uniform float photo;
    uniform sampler2D tex;
    vec2 versPhoto(vec2 p){
      float e = max(taille.x / image.x, taille.y / image.y);
      return (p + (image * e - taille) * cadrage) / (image * e);
    }
    void main(){
      vec2 p = vec2(gl_FragCoord.x, taille.y - gl_FragCoord.y);
      float u = min(taille.x, taille.y);
      vec2 pente = vec2(0.);
      for(int i = 0; i < ${MAX}; i++){
        float t = gouttes[i].z;
        if(t < 0.) continue;
        vec2 v = (p - gouttes[i].xy) / u;
        float d = length(v) + .0001;
        float front = t * .17;
        float onde = sin((d - front) * 95.) * exp(-pow((d - front) * 13., 2.));
        pente += v / d * onde * exp(-t * 1.05) * smoothstep(0., .12, t) * smoothstep(${DUREE}, 3., t);
      }
      float eclat = max(0., dot(pente, normalize(vec2(-.6, -.8))));
      vec3 lueur = vec3(.99, .86, .9);
      if(photo < .5){
        float a = eclat * .3;
        gl_FragColor = vec4(lueur * a, a);
        return;
      }
      vec3 base = texture2D(tex, versPhoto(p)).rgb;
      float surface = 1. - smoothstep(.12, .34, dot(base, vec3(.3, .59, .11)));
      vec3 c = texture2D(tex, versPhoto(p + pente * u * mix(.006, .03, surface))).rgb;
      gl_FragColor = vec4(c + lueur * eclat * mix(.05, .34, surface), 1.);
    }`;

  const prog = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, sommet], [gl.FRAGMENT_SHADER, couleur]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  const lien = (n) => gl.getUniformLocation(prog, n);
  const L = { taille: lien('taille'), image: lien('image'), cadrage: lien('cadrage'), gouttes: lien('gouttes'), photo: lien('photo') };

  // En ouvrant le fichier sans serveur, le navigateur interdit de lire la photo :
  // dans ce cas on dessine seulement les reflets par-dessus.
  let avecPhoto = 1;
  try {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const cote of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, cote, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
  } catch { avecPhoto = 0; }

  let ratio = 1, visible = true, boucle = 0, prochaine = 0;
  const gouttes = [];
  const mesurer = () => {
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    toile.width = toile.clientWidth * ratio;
    toile.height = toile.clientHeight * ratio;
    gl.viewport(0, 0, toile.width, toile.height);
    const [x, y] = getComputedStyle(photo).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    gl.uniform2f(L.taille, toile.width, toile.height);
    gl.uniform2f(L.image, photo.naturalWidth, photo.naturalHeight);
    gl.uniform2f(L.cadrage, x, y);
    gl.uniform1f(L.photo, avecPhoto);
  };
  const tomber = (x, y) => {
    gouttes.push({ x, y, t: performance.now() });
    if (gouttes.length > MAX) gouttes.shift();
  };
  const dessiner = (t) => {
    if (t > prochaine) {
      tomber(toile.clientWidth * (.3 + Math.random() * .45), toile.clientHeight * (.35 + Math.random() * .4));
      prochaine = t + 2600;
    }
    const v = new Float32Array(MAX * 3).fill(-1);
    gouttes.forEach((g, i) => {
      const age = (t - g.t) / 1000;
      v.set([g.x * ratio, g.y * ratio, age < DUREE ? Math.max(age, 0) : -1], i * 3);
    });
    gl.uniform3fv(L.gouttes, v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    boucle = visible ? requestAnimationFrame(dessiner) : 0;
  };

  let dernier = null;
  zone.addEventListener('pointermove', (e) => {
    const r = zone.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (!dernier || Math.hypot(x - dernier.x, y - dernier.y) > 110) { tomber(x, y); dernier = { x, y }; }
  });
  zone.addEventListener('pointerdown', (e) => {
    const r = zone.getBoundingClientRect();
    tomber(e.clientX - r.left, e.clientY - r.top);
  });
  new ResizeObserver(mesurer).observe(zone);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !boucle) boucle = requestAnimationFrame(dessiner);
  }).observe(zone);
  mesurer();
}
if (!calme && document.querySelector('.accueil img')) {
  const photo = document.querySelector('.accueil img');
  if (photo.complete) eau(); else photo.addEventListener('load', eau, { once: true });
}

/* ---------- L'expérience : une minute guidée ---------- */
if (document.querySelector('#lancer')) {
  const bouton = document.querySelector('#lancer');
  const paumes = document.querySelector('.paumes');
  const compte = paumes.querySelector('.compte');
  const consigne = document.querySelector('.consigne');
  const etapes = [
    ['frotter', 15, 'Frottez vos paumes l’une contre l’autre, de plus en plus vite.'],
    ['ecarter', 15, 'Écartez-les doucement, face à face, à la largeur de vos épaules.'],
    ['rapprocher', 20, 'Rapprochez-les très lentement, sans jamais les toucher. Écoutez ce qui se passe entre elles.'],
  ];
  let minuterie = 0;

  const arreter = (texte, libelle) => {
    clearInterval(minuterie);
    minuterie = 0;
    paumes.dataset.etape = 'repos';
    compte.textContent = '';
    consigne.textContent = texte;
    bouton.textContent = libelle;
  };
  const jouer = (n) => {
    if (n === etapes.length) {
      arreter('De la chaleur ? Des picotements ? Comme un aimant ? Ou rien du tout, et c’est très bien aussi. Imaginez maintenant une heure entière.', 'Recommencer');
      return;
    }
    const [nom, duree, texte] = etapes[n];
    let reste = duree;
    paumes.dataset.etape = nom;
    consigne.textContent = texte;
    compte.textContent = reste;
    minuterie = setInterval(() => {
      reste -= 1;
      compte.textContent = reste;
      if (reste === 0) { clearInterval(minuterie); jouer(n + 1); }
    }, 1000);
  };
  bouton.addEventListener('click', () => {
    if (minuterie) { arreter('On s’arrête là. Vous pourrez reprendre quand vous voudrez.', 'Reprendre du début'); return; }
    bouton.textContent = 'Arrêter';
    jouer(0);
    if (innerWidth <= 820) paumes.scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'center' });
  });
}

/* ---------- Formulaire de contact ---------- */
if (document.querySelector('.formulaire')) {
  const formulaire = document.querySelector('.formulaire');
  const bouton = formulaire.querySelector('button');
  const retour = formulaire.querySelector('.retour');
  const dire = (texte, erreur) => {
    retour.textContent = texte;
    retour.classList.toggle('erreur', erreur);
  };

  // Sur l'accueil, le formulaire est replié derrière un bouton (sans JavaScript, il reste visible)
  const ouvrir = document.querySelector('.ouvrir');
  const volet = document.querySelector('.volet');
  if (ouvrir && volet) {
    const invitation = ouvrir.textContent;
    const deplier = (oui, direct) => {
      volet.classList.toggle('direct', direct);
      volet.classList.toggle('ouvert', oui);
      volet.inert = !oui;
      ouvrir.setAttribute('aria-expanded', oui);
      ouvrir.textContent = oui ? 'Refermer le formulaire' : invitation;
    };
    ouvrir.hidden = false;
    deplier(location.hash === '#ecrire', true);
    ouvrir.addEventListener('click', () => {
      const oui = !volet.classList.contains('ouvert');
      deplier(oui, false);
      // À la souris, on peut taper tout de suite ; au doigt, on évite de faire surgir le clavier
      if (oui && matchMedia('(pointer: fine)').matches) formulaire.elements.nom.focus({ preventScroll: true });
    });

    // Les autres boutons du site ouvrent le formulaire avant d'y descendre
    for (const lien of document.querySelectorAll('a[href="#ecrire"]')) {
      lien.addEventListener('click', () => deplier(true, true));
    }

    // Le bouton « Demander un rendez-vous » du bol Kansu choisit déjà le bon massage dans la liste
    for (const lien of document.querySelectorAll('[data-sujet]')) {
      lien.addEventListener('click', () => {
        formulaire.querySelector(`option[data-cle="${lien.dataset.sujet}"]`).selected = true;
      });
    }
  }

  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const adresse = formulaire.getAttribute('action');
    if (!adresse) {
      dire('Le formulaire n’est pas encore en service : votre message n’a pas été envoyé.', true);
      return;
    }
    bouton.disabled = true;
    dire('Envoi en cours…', false);
    try {
      const reponse = await fetch(adresse, {
        method: 'POST',
        body: new FormData(formulaire),
        headers: { Accept: 'application/json' },
      });
      if (!reponse.ok) throw new Error(reponse.status);
      formulaire.reset();
      dire('Merci, votre message est bien parti. Je vous réponds dès que possible.', false);
    } catch {
      dire('L’envoi n’a pas fonctionné. Votre message est toujours là, réessayez dans un instant.', true);
    }
    bouton.disabled = false;
  });
}
