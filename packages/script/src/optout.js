// Nvivio's objection box for a site's privacy page: one line where it should appear,
//   <script defer src="https://nviv.io/optout.js"></script>
// shows a checkbox in the page's language (data-lang, else <html lang>). Unticking it
// stores the objection in the cookie the script reads anyway: _nvivio_sid=0, two years,
// on the widest domain so it covers every subdomain. s.js then sends nothing, also on
// the open page. Ticking it again removes that cookie. In cookie mode the box shows the
// visitor's code, which the site needs to export or delete their data. A browser that
// sends Global Privacy Control is never counted, and the box says so.
(function (d) {
  var el = d.currentScript;
  if (!el) return;
  var CK = '_nvivio_sid';
  var TWO_YEARS = 63072000;
  // Per language: the checkbox, counted, not counted, Global Privacy Control, the code.
  var T = {
    en: ["Count my visits in this site's statistics", 'Your visits are counted.', 'Your visits are not counted. A cookie on this device remembers that.', 'Your browser asks not to be tracked (Global Privacy Control), so your visits to this site are not counted.', 'Your visitor code, to see or delete your data:'],
    bg: ['Включвай посещенията ми в статистиката на този сайт', 'Посещенията ви се отчитат.', 'Посещенията ви не се отчитат. Бисквитка на това устройство помни това.', 'Браузърът ви иска да не бъдете проследявани (Global Privacy Control), затова посещенията ви на този сайт не се отчитат.', 'Вашият код на посетител, за да видите или изтриете данните си:'],
    cs: ['Započítávat mé návštěvy do statistik tohoto webu', 'Vaše návštěvy se započítávají.', 'Vaše návštěvy se nezapočítávají. Pamatuje si to cookie v tomto zařízení.', 'Váš prohlížeč žádá, aby nebyl sledován (Global Privacy Control), proto se vaše návštěvy tohoto webu nezapočítávají.', 'Váš kód návštěvníka, chcete-li vidět nebo smazat svá data:'],
    da: ['Tæl mine besøg med i dette websteds statistik', 'Dine besøg tælles med.', 'Dine besøg tælles ikke med. En cookie på denne enhed husker det.', 'Din browser beder om ikke at blive sporet (Global Privacy Control), så dine besøg på dette websted tælles ikke med.', 'Din besøgskode, hvis du vil se eller slette dine data:'],
    de: ['Meine Besuche in der Statistik dieser Website mitzählen', 'Ihre Besuche werden mitgezählt.', 'Ihre Besuche werden nicht mitgezählt. Ein Cookie auf diesem Gerät merkt sich das.', 'Ihr Browser bittet darum, nicht verfolgt zu werden (Global Privacy Control), daher werden Ihre Besuche auf dieser Website nicht gezählt.', 'Ihr Besuchercode, um Ihre Daten einzusehen oder löschen zu lassen:'],
    el: ['Να μετρώνται οι επισκέψεις μου στα στατιστικά αυτού του ιστότοπου', 'Οι επισκέψεις σας μετρώνται.', 'Οι επισκέψεις σας δεν μετρώνται. Ένα cookie σε αυτή τη συσκευή το θυμάται.', 'Το πρόγραμμα περιήγησής σας ζητά να μην παρακολουθείστε (Global Privacy Control), γι’ αυτό οι επισκέψεις σας σε αυτόν τον ιστότοπο δεν μετρώνται.', 'Ο κωδικός επισκέπτη σας, για να δείτε ή να διαγράψετε τα δεδομένα σας:'],
    es: ['Contar mis visitas en las estadísticas de este sitio', 'Tus visitas se cuentan.', 'Tus visitas no se cuentan. Una cookie en este dispositivo lo recuerda.', 'Tu navegador pide no ser rastreado (Global Privacy Control), así que tus visitas a este sitio no se cuentan.', 'Tu código de visitante, para ver o eliminar tus datos:'],
    et: ['Arvesta minu külastusi selle saidi statistikas', 'Sinu külastusi arvestatakse.', 'Sinu külastusi ei arvestata. Seda mäletab küpsis selles seadmes.', 'Sinu brauser palub, et sind ei jälgitaks (Global Privacy Control), seega sinu külastusi sellel saidil ei arvestata.', 'Sinu külastajakood, et oma andmeid näha või kustutada:'],
    fi: ['Laske käyntini mukaan tämän sivuston tilastoihin', 'Käyntisi lasketaan mukaan.', 'Käyntejäsi ei lasketa mukaan. Tämän laitteen eväste muistaa valintasi.', 'Selaimesi pyytää, ettei sinua seurata (Global Privacy Control), joten käyntejäsi tällä sivustolla ei lasketa.', 'Kävijäkoodisi, jos haluat nähdä tai poistaa tietosi:'],
    fr: ['Compter mes visites dans les statistiques de ce site', 'Vos visites sont comptées.', 'Vos visites ne sont pas comptées. Un cookie sur cet appareil s’en souvient.', 'Votre navigateur demande à ne pas être suivi (Global Privacy Control) : vos visites sur ce site ne sont donc pas comptées.', 'Votre code de visiteur, pour consulter ou supprimer vos données :'],
    ga: ['Áirigh mo chuairteanna i staitisticí an tsuímh seo', 'Áirítear do chuairteanna.', 'Ní áirítear do chuairteanna. Coinníonn fianán ar an ngléas seo cuimhne air sin.', 'Iarrann do bhrabhsálaí gan tú a rianú (Global Privacy Control), mar sin ní áirítear do chuairteanna ar an suíomh seo.', 'Do chód cuairteora, chun do shonraí a fheiceáil nó a scriosadh:'],
    hr: ['Uračunaj moje posjete u statistiku ove stranice', 'Vaši se posjeti broje.', 'Vaši se posjeti ne broje. Kolačić na ovom uređaju to pamti.', 'Vaš preglednik traži da vas se ne prati (Global Privacy Control), pa se vaši posjeti ovoj stranici ne broje.', 'Vaš kod posjetitelja, za uvid u podatke ili njihovo brisanje:'],
    hu: ['Számolja bele a látogatásaimat az oldal statisztikájába', 'A látogatásai beleszámítanak.', 'A látogatásai nem számítanak bele. Ezt egy süti jegyzi meg ezen az eszközön.', 'A böngészője azt kéri, hogy ne kövessék (Global Privacy Control), ezért az oldalon tett látogatásai nem számítanak bele.', 'Az Ön látogatói kódja, ha meg szeretné nézni vagy törölni az adatait:'],
    it: ['Conta le mie visite nelle statistiche di questo sito', 'Le tue visite vengono contate.', 'Le tue visite non vengono contate. Un cookie su questo dispositivo lo ricorda.', 'Il tuo browser chiede di non essere tracciato (Global Privacy Control), quindi le tue visite a questo sito non vengono contate.', 'Il tuo codice visitatore, per vedere o cancellare i tuoi dati:'],
    lt: ['Įtraukti mano apsilankymus į šios svetainės statistiką', 'Jūsų apsilankymai skaičiuojami.', 'Jūsų apsilankymai neskaičiuojami. Tai įsimena slapukas šiame įrenginyje.', 'Jūsų naršyklė prašo jūsų nesekti (Global Privacy Control), todėl jūsų apsilankymai šioje svetainėje neskaičiuojami.', 'Jūsų lankytojo kodas, jei norite matyti ar ištrinti savo duomenis:'],
    lv: ['Iekļaut manus apmeklējumus šīs vietnes statistikā', 'Jūsu apmeklējumi tiek uzskaitīti.', 'Jūsu apmeklējumi netiek uzskaitīti. To atceras sīkdatne šajā ierīcē.', 'Jūsu pārlūks lūdz jūs neizsekot (Global Privacy Control), tāpēc jūsu apmeklējumi šajā vietnē netiek uzskaitīti.', 'Jūsu apmeklētāja kods, lai skatītu vai dzēstu savus datus:'],
    mt: ['Għodd iż-żjarat tiegħi fl-istatistika ta’ dan is-sit', 'Iż-żjarat tiegħek jingħaddu.', 'Iż-żjarat tiegħek ma jingħaddux. Cookie fuq dan l-apparat jiftakar dan.', 'Il-browser tiegħek jitlob li ma tiġix segwit (Global Privacy Control), għalhekk iż-żjarat tiegħek f’dan is-sit ma jingħaddux.', 'Il-kodiċi tal-viżitatur tiegħek, biex tara jew tħassar id-data tiegħek:'],
    nl: ['Tel mijn bezoeken mee in de statistieken van deze site', 'Je bezoeken worden meegeteld.', 'Je bezoeken worden niet meegeteld. Een cookie op dit toestel onthoudt dat.', 'Je browser vraagt om niet gevolgd te worden (Global Privacy Control), dus je bezoeken aan deze site worden niet meegeteld.', 'Je bezoekerscode, om je gegevens in te zien of te laten wissen:'],
    pl: ['Uwzględniaj moje wizyty w statystykach tej witryny', 'Twoje wizyty są liczone.', 'Twoje wizyty nie są liczone. Plik cookie na tym urządzeniu to zapamiętuje.', 'Twoja przeglądarka prosi o nieśledzenie (Global Privacy Control), więc Twoje wizyty w tej witrynie nie są liczone.', 'Twój kod odwiedzającego, aby zobaczyć lub usunąć swoje dane:'],
    pt: ['Contar as minhas visitas nas estatísticas deste site', 'As suas visitas são contadas.', 'As suas visitas não são contadas. Um cookie neste dispositivo guarda essa escolha.', 'O seu navegador pede para não ser seguido (Global Privacy Control), por isso as suas visitas a este site não são contadas.', 'O seu código de visitante, para ver ou apagar os seus dados:'],
    ro: ['Include vizitele mele în statisticile acestui site', 'Vizitele dumneavoastră sunt numărate.', 'Vizitele dumneavoastră nu sunt numărate. Un cookie de pe acest dispozitiv reține acest lucru.', 'Browserul dumneavoastră cere să nu fiți urmărit (Global Privacy Control), așa că vizitele dumneavoastră pe acest site nu sunt numărate.', 'Codul dumneavoastră de vizitator, pentru a vedea sau șterge datele:'],
    sk: ['Započítavať moje návštevy do štatistík tejto stránky', 'Vaše návštevy sa započítavajú.', 'Vaše návštevy sa nezapočítavajú. Pamätá si to súbor cookie v tomto zariadení.', 'Váš prehliadač žiada, aby ste neboli sledovaní (Global Privacy Control), preto sa vaše návštevy tejto stránky nezapočítavajú.', 'Váš kód návštevníka, ak chcete vidieť alebo vymazať svoje údaje:'],
    sl: ['Štej moje obiske v statistiko tega spletnega mesta', 'Vaši obiski se štejejo.', 'Vaši obiski se ne štejejo. To si zapomni piškotek v tej napravi.', 'Vaš brskalnik prosi, da vas ne sledijo (Global Privacy Control), zato se vaši obiski na tem spletnem mestu ne štejejo.', 'Vaša koda obiskovalca, da si ogledate ali izbrišete svoje podatke:'],
    sv: ['Räkna med mina besök i webbplatsens statistik', 'Dina besök räknas.', 'Dina besök räknas inte. En kaka på den här enheten kommer ihåg det.', 'Din webbläsare ber om att inte spåras (Global Privacy Control), så dina besök på webbplatsen räknas inte.', 'Din besökarkod, för att se eller radera dina uppgifter:']
  };
  var lang = (el.getAttribute('data-lang') || d.documentElement.lang || navigator.language || 'en').slice(0, 2).toLowerCase();
  var t = T[lang] || T.en;

  function value() {
    var m = d.cookie.match('(?:^|; )' + CK + '=([^;]*)');
    return m && m[1];
  }

  // This host and every domain above it, widest first: site.be before www.site.be.
  function domains() {
    var parts = location.hostname.split('.');
    var out = [];
    for (var i = parts.length - 2; i >= 0; i--) out.push(parts.slice(i).join('.'));
    return out;
  }

  // Gone on every level the script or an earlier box may have used (an expiry in the
  // past is understood everywhere; max-age=0 not by every engine).
  var GONE = '=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT';
  function clear() {
    d.cookie = CK + GONE;
    domains().forEach(function (dom) {
      d.cookie = CK + GONE + ';domain=' + dom;
    });
  }

  // The objection on the widest domain the browser accepts (not a public suffix such as
  // co.uk), as s.js sets its cookie; on localhost or an IP address, on the host itself.
  function object() {
    clear();
    var all = domains();
    for (var i = 0; i < all.length && value() != '0'; i++) d.cookie = CK + '=0;path=/;max-age=' + TWO_YEARS + ';SameSite=Lax;domain=' + all[i];
    if (value() != '0') d.cookie = CK + '=0;path=/;max-age=' + TWO_YEARS + ';SameSite=Lax';
  }

  var box = d.createElement('p');
  box.className = 'nvivio-optout';
  if (navigator.globalPrivacyControl === true) {
    box.textContent = t[3];
  } else {
    var input = d.createElement('input');
    input.type = 'checkbox';
    var label = d.createElement('label');
    label.append(input, ' ' + t[0]);
    var status = d.createElement('span');
    status.setAttribute('role', 'status');
    var code = d.createElement('span');
    var last;
    var show = function () {
      var v = value();
      input.checked = v != '0';
      status.textContent = v == '0' ? t[2] : t[1];
      // A cookie id (cookie mode, after consent) is the visitor's code at the site. It
      // stays on screen after an objection, so they can still ask to delete their data.
      if (v && v != '0') last = v;
      code.textContent = last ? ' ' + t[4] + ' c:' + last : '';
    };
    input.addEventListener('change', function () {
      input.checked ? clear() : object();
      show();
    });
    box.append(label, d.createElement('br'), status, code);
    show();
  }
  el.parentNode.insertBefore(box, el);
})(document);
