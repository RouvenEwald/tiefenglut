'use strict';
/* Erklärungen zu allen Reglern und der kleine i-Knopf dazu.
   Ein Eintrag ist ein Text oder eine Funktion (Bauplan, Anteil im Ausgleich) => Text mit den aktuellen Werten. */
const dez = v => String(Math.round(v * 10) / 10).replace('.', ',');

const HILFE = {
  /* ---------- Waffe ---------- */
  gun: {
    slot: 'Die Hauptwaffe schießt ohne Ende. Eine Spezialwaffe hat ein Magazin und muss nachladen, dafür darf jeder Schuss mehr anrichten.',
    iv: 'So lange dauert es bis zum nächsten Schuss, kleiner ist also schneller. Zum Vergleich: Kettengewehr 0,09 s, Plasmawerfer 0,42 s. Zusammen gehen höchstens 80 Geschosse pro Sekunde.',
    ammo: 'So viele Schüsse hast du, bevor nachgeladen wird. Schießt du 2,5 Sekunden nicht, kommen einzelne Schüsse von selbst zurück.',
    rl: 'So lange dauert es, bis ein leeres Magazin wieder voll ist. Mit dem Nachtfalter geht es schneller.',
    n: 'So viele Geschosse kommen bei jedem Schuss gleichzeitig heraus. Jedes macht den vollen Schaden und setzt sein eigenes Wesen aus.',
    pat: 'Zufällig streut wie eine Schrotflinte, Fächer verteilt die Geschosse gleichmäßig, Nebeneinander schickt sie parallel los, Rundum schießt in alle Richtungen.',
    spread: 'So weit weichen die Geschosse nach jeder Seite von der Zielrichtung ab. 0° fliegt genau geradeaus.',
    spd: 'Tempo beim Abschuss. Zum Vergleich: Ein Schiff schafft höchstens 330, das Kettengewehr schießt mit 520.',
    kick: 'Stößt dein eigenes Schiff beim Schießen nach hinten. Bei sehr schnellem Feuer wird der einzelne Stoß kleiner, damit du noch steuern kannst.',
    stick: 'Fliegt: Das Geschoss geht beim Aufprall hoch. Klebt und lauert: Es bleibt als Mine am Fels, bis ein Gegner nahe genug kommt. Gegner können Minen abschießen.',
    prox: 'So nah muss ein Gegner kommen, damit die Mine hochgeht. Ein Schiff ist etwa 20 breit. Scharf ist sie 0,6 Sekunden nach dem Abschuss.',
    g: 'Bei 0 % fliegt das Geschoss geradeaus, bei 100 % fällt es so stark wie ein Schiff. Unter null steigt es nach oben. Die Schwerkraft der Welt zählt mit.',
    life: s => 'So lange fliegt das Geschoss höchstens. Danach geht es von selbst hoch, auch mitten in der Luft.' + (s.acc || s.drag || s.home || s.g ? '' : ` Gerade reicht es etwa ${Math.round(s.spd * s.life / 10) * 10} weit, eine mittlere Welt ist 1600 breit.`),
    acc: 'Das Geschoss wird im Flug immer schneller, wie eine Rakete. Die eingebaute Rakete hat 620.',
    bounce: 'So viel Tempo bleibt übrig, wenn es von einer Wand abprallt. Aus heißt: Es geht beim ersten Kontakt hoch. Über 100 % wird es mit jedem Aufprall schneller.',
    home: 'So stark lenkt das Geschoss zum nächsten Gegner, bis 460 weit. Der eingebaute Zielsucher hat 3,5.',
    wave: 'Das Geschoss pendelt beim Fliegen um die Schusslinie. Mehr Grad heißt größere Bögen.',
    drag: 'Bremst das Geschoss im Flug ab. Gut für kurze Reichweiten.',
    dig: 'Das Geschoss frisst sich durch den Fels, statt am Rand hochzugehen. Die Zahl ist der Radius des Gangs. Durch Stahl und den Kartenrand kommt es nicht.',
    fair: 'Ausgeglichen: Ist eine Waffe zu stark, zählt nur ein Teil vom Schaden, auch bei Wesen. Alles andere bleibt, wie du es einstellst. Ohne Grenzen: Jeder Wert gilt voll.',
    dmg: s => 'Schaden, wenn ein Geschoss das Schiff direkt trifft. Zum Vergleich: Der Falke hat 100 Hülle, eine Kugel aus dem Kettengewehr macht 4,2.' + (s.pet ? ` Der Schaden von „${PETS[s.pet].name}“ steht im Reiter „Wesen“.` : ''),
    sd: 'Schaden in der Mitte der Explosion, zum Rand hin wird er weniger. Wirkt nur mit einem Explosionsradius. Deine eigene Explosion trifft dich mit halbem Schaden.',
    sr: 'So weit reicht die Explosion. Ein Schiff ist etwa 20 breit, die eingebaute Rakete hat 58.',
    ex: s => 'Radius des Lochs, das der Einschlag in den Fels reißt. Es macht selbst keinen Schaden.' + (s.eff === 'erde' ? ' Beim Effekt „Baut Erde“ ist es stattdessen die Größe des Haufens.' : ''),
    push: 'Schleudert Schiffe in der Nähe des Einschlags weg. Unter null zieht es sie heran. Aus heißt: ein normaler Stoß, der zum Explosionsschaden passt.',
    burst: 'So viele kleine Splitter fliegen beim Einschlag weg. Jeder macht etwa ein Drittel vom Direkttreffer und 40 % vom Explosionsschaden.',
    eff: 'Flammen brennen am Boden weiter. Lähmung legt Gegner eine halbe Sekunde still. Baut Erde lässt einen festen Haufen entstehen.',
    size: 'Größe des Geschosses. Große Geschosse treffen auch etwas leichter.',
    glow: 'Wie stark das Geschoss leuchtet. Das ist nur Optik.',
    imp: 'Wie groß der Einschlag aussieht. Das ist nur Optik, der Explosionsradius bleibt gleich.',
    pitch: 'Unter 100 % klingt der Schuss tiefer, darüber höher.',
    /* ---------- Wesen: '' gilt für alle ohne eigenen Text ---------- */
    pn: { '': 'So viele setzt jedes Geschoss beim Einschlag aus. Kommen mehrere Geschosse aus einem Schuss, zählt das für jedes einzeln.', schleim: 'So viel Schleim setzt jedes Geschoss ab. 3 ergibt einen Klumpen, der etwas größer ist als ein Schiff.', schaum: 'So viele Keime setzt jedes Geschoss ab. Aus jedem wuchert ein eigener Schaum.', sand: 'Eins davon sind 6 Körner. Kommen mehrere Geschosse aus einem Schuss, zählt das für jedes einzeln.' },
    pm: { '': 'So viele dürfen von dieser Waffe gleichzeitig da sein, die Zahl gilt genau. Jeder weitere Treffer ersetzt das älteste. Solange du den Regler nicht anfasst, wächst er mit Magazin und Geschossen mit, damit jeder Schuss etwas hinterlässt.', schleim: 'So viel Schleim darf von dieser Waffe gleichzeitig da sein, im selben Maß wie die Menge je Treffer. Ist es mehr, trocknet zuerst weg, was gerade niemand sieht, dann der älteste.', schaum: 'So groß darf der ganze Schaum dieser Waffe werden. Eins davon sind 5 Blasen, 48 füllen eine kleine Höhle. Ob er so groß wird, hängt auch von Lebensdauer und Wuchstempo ab. Ausgewachsen kriecht er weiter auf Gegner in der Nähe zu. Ist alles voll, teilen sich mehrere Schaumberge den Platz.' },
    pl: { '': 'Nach dieser Zeit verschwindet es von selbst.', krabbler: 'Nach dieser Zeit explodiert er von selbst.', wucher: 'So lange wächst die Wurzel. Ihr Fels bleibt danach stehen.', schleim: 'Nach etwa dieser Zeit trocknet der Schleim weg.', schaum: 'So lange wuchert er. Danach fällt er in sich zusammen. Mehr Zeit heißt also auch mehr Schaum.' },
    ph: s => `Die Lebenspunkte des Wesens, genau wie die Hülle deines Schiffs. So viel Schaden müssen Gegner machen, um es zu zerstören. ${dez(s.ph)} heißt: etwa ${Math.ceil(s.ph / 4.2)} Treffer mit dem Kettengewehr.` + (s.pet === 'schaum' ? ' Das gilt für jede Blase einzeln, Explosionen erwischen viele auf einmal. Weggeschossener Schaum wächst nach.' : s.pet === 'krabbler' ? ' Danach explodiert er an Ort und Stelle.' : ''),
    pv: { '': 'Wie schnell es sich bewegt. Ein Schiff schafft höchstens 330.', schleim: 'Wie schnell der Schleim höchstens an Wänden und Hängen hinunterläuft.', schaum: 'Wie schnell sich der Rand anfangs vorschiebt. Je größer der Schaum, desto gemächlicher wächst er.', wucher: 'Wie schnell die Wurzel wächst. Ein Schiff schafft höchstens 330.' },
    pr: { '': 'So weit bemerkt es Gegner, auch hinter Fels. Eine mittlere Welt ist 1600 breit.', turm: 'So weit schießt der Turm. Er braucht freie Sicht, hinter Fels ist man sicher.', schaum: 'Ist ein Gegner so nah, wuchert der Schaum bevorzugt auf ihn zu. Sonst wächst er in alle Richtungen.' },
    pk: 'Niedrig ist dünnflüssig und zerläuft schnell. Hoch ist zäh wie Honig: Er hängt lange an der Decke, hält zusammen und tropft langsam.',
    pd: {
      turm: (s, q) => `So viel Schaden macht jede Kugel des Turms, der eingebaute Geschützturm hat 3. Zusammen mit der Zeit zwischen zwei Kugeln sind das gerade ${dez(s.pd * q / s.pt)} Schaden pro Sekunde, wenn alles trifft.`,
      schaum: 'So viel Schaden macht er pro Sekunde, solange ein Schiff im Schaum steckt. Er bremst es auch. Viele Blasen auf einmal schaden nicht mehr.',
      krabbler: 'Schaden in der Mitte seiner Explosion, zum Rand hin wird er weniger.',
      schwarm: 'So viel Schaden macht der Schwarm pro Sekunde, solange er am Schiff ist.',
      wurm: 'So viel Schaden macht er pro Sekunde, solange er zubeißt. Nach 1,6 Sekunden lässt er kurz los.',
      schleim: 'So viel Schaden macht der Schleim pro Sekunde bei Berührung. Er bremst es auch. Viel Schleim auf einmal ätzt nicht stärker, er ist nur schwerer zu meiden.',
      sand: 'So viel Schaden macht ein Körnchen, wenn es ein Schiff trifft. Jedes zählt nur einmal.',
      wucher: 'So viel Schaden macht die Wurzel pro Sekunde, solange ihre Spitze am Schiff ist. Sie bremst es auch.'
    },
    pt: (s, q) => `So lange wartet der Turm zwischen zwei Kugeln, kleiner ist also schneller. Gerade sind das ${dez(1 / s.pt)} Kugeln und ${dez(s.pd * q / s.pt)} Schaden pro Sekunde, wenn alles trifft.`,
    pz: { '': 'Wie groß es ist. Große treffen leichter, sind aber auch leichter abzuschießen.', turm: 'Wie groß der Turm ist. Ein großer ist leichter abzuschießen.', krabbler: 'Wie groß er ist. Große explodieren auch in einem größeren Umkreis.', wurm: 'Wie dick der Wurm und seine Gänge sind.', schleim: 'Wie dick die Masse ist. Mehr Dicke ergibt größere Klumpen und Pfützen.', schaum: 'Wie groß jede Blase ist. Große Blasen füllen die Höhle schneller.', sand: 'Große Körner türmen höhere Haufen auf.', wucher: 'Wie dick die Wurzel ist und der Fels, der stehen bleibt.' }
  },

  /* ---------- Welt ---------- */
  world: {
    room: 'Wie groß die Höhlenräume sind. Große Räume geben mehr Platz zum Ausweichen.',
    tun: 'Wie breit die Gänge zwischen den Räumen sind.',
    loops: 'So viele zusätzliche Gänge gibt es. Bei 0 % bleibt nur das Nötigste, dann gibt es viele Sackgassen.',
    amp: 'Wie zerklüftet die Wände sind. 0 ist glatt, hohe Werte ergeben Zacken und Nischen.',
    isl: 'Wie groß die Felsinseln in der Höhle sind. Bei 0 % gibt es keine.',
    vein: 'Niedrig verteilt die Materialien in vielen kleinen Flecken, hoch in wenigen großen Adern.',
    hue: 'Dreht die Farben der gewählten Farbwelt weiter. Das ist nur Optik.',
    lvl: 'Wie hoch Wasser oder Lava in der Höhle steht. In Wasser treiben Schiffe nach oben, Lava verbrennt sie.',
    g: 'Wie stark Schiffe und Geschosse nach unten gezogen werden. Bei 0 % schwebst du wie im Weltall.',
    bounce: 'So viel Tempo behält ein Schiff, wenn es an eine Wand stößt. Niedrig bremst, hoch wirft es zurück.',
    soft: 'Macht alle Explosionskrater in dieser Welt größer oder kleiner, egal mit welcher Waffe.',
    brush: 'Wie breit du malst. Mit zwei Fingern kannst du hineinzoomen und genauer arbeiten.',
    m3: 'So viel vom Fels wird zu Erde. Krater werden darin fast anderthalbmal so groß.',
    m4: 'So viel vom Fels wird zu Granit. Krater werden darin nur halb so groß.',
    m5: 'So viel vom Fels wird zu Sprengstoff. Ein Treffer zündet ihn, und die Explosion läuft durch die ganze Ader.',
    m6: 'So viel vom Fels wird zu Gummi. Schiffe prallen mit vollem Tempo ab.',
    m7: 'So viel vom Fels wird zu Glut. Berührung kostet 30 Hülle pro Sekunde.',
    m8: 'So viel vom Fels wird zu Stahl. Keine Waffe kommt durch, zu viel davon kann Wege versperren.'
  },

  /* ---------- Steuerung ---------- */
  steer: {
    size: 'Wie groß der Steuerkreis ist. Größer steuert genauer, kleiner braucht weniger Daumenweg.',
    ring: 'Ab diesem Abstand von der Mitte gibt das Schiff Schub. Weiter innen zielst du nur.',
    rt: 'Ziehst du gegen die Blickrichtung und bist in dieser Zeit am Rand, fliegt das Schiff rückwärts. Sonst wendet es. Wendet es ungewollt, stell den Wert höher.',
    up: 'So weit musst du den Daumen hochschieben, bis der Schub einsetzt.',
    zone: 'Verschiebt die Grenze zwischen Zielen (darunter) und Schub (darüber). Höher heißt mehr Platz zum Zielen.',
    tilt: 'So weit musst du das Handy neigen, bis das Schiff mit vollem Tempo dreht. Kleiner ist empfindlicher.',
    turn: 'Wie schnell das Schiff dreht. 100 % ist das normale Tempo deines Schiffs.',
    curve: 'Bei hohen Werten dreht das Schiff bei kleinen Bewegungen langsamer, dann zielst du feiner. Das volle Tempo bleibt gleich.',
    dead: 'In diesem Bereich um die Mitte passiert nichts. Mehr davon hilft, wenn das Schiff zittert.',
    alpha: 'Wie deutlich du die Knöpfe im Spiel siehst.'
  }
};

/* Welche Erklärungen offen sind, bleibt beim Neuzeichnen erhalten */
const hilfeOffen = new Set();
/* i-Knopf an host hängen, Text hinter after einfügen. Gibt eine Funktion zurück, die den Text auffrischt */
function hilfe(host, after, bereich, key, name, s, q) {
  let t = HILFE[bereich][key]; if (t && typeof t === 'object') t = t[s && s.pet] || t['']; if (!t) return () => {};
  const id = bereich + key, b = document.createElement('button'), p = document.createElement('p'); b.type = 'button'; b.className = 'ib'; b.textContent = 'i'; b.setAttribute('aria-label', 'Erklärung: ' + name); p.className = 'inf'; host.append(b); after.after(p);
  const show = () => { const on = hilfeOffen.has(id); b.setAttribute('aria-expanded', on); p.hidden = !on; if (on) { const n = q ? q() : 1, x = (typeof t === 'function' ? t(s, n) : t) + (n < 1 && ['dmg', 'sd', 'pd', 'pt'].includes(key) ? ' Deine Waffe ist schon stärker als 100, deshalb drückt der Ausgleich den Schaden. Mehr einstellen bringt erst etwas mit „Ohne Grenzen“ im Reiter „Wirkung“.' : ''); if (p.textContent !== x) p.textContent = x; } };
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (!hilfeOffen.delete(id)) hilfeOffen.add(id); Sound.play('klick'); show(); if (!p.hidden) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; show(); return show;
}
