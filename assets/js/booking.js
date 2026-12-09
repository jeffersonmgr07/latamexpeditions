/**
 * Latam Expeditions — reserva unificada para experiencias y paquetes.
 * Adultos/niños, nacionalidades, hotel/ocupación y pago seguro con PayPal.
 */
(function () {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const BASE = document.documentElement.dataset.base || './';
  // Borde dorado pulsante; el reloj se basa en fecha absoluta del servidor.
  if(!document.getElementById('lxBlackFridayCouponCSS')){
    const style=document.createElement('style');
    style.id='lxBlackFridayCouponCSS';
    style.textContent=`
      .lx-bf-status{text-align:center;margin:12px auto 6px;max-width:400px}
      .lx-bf-badge{display:inline-block;padding:9px 17px;border:2px solid #e2ac18;
        border-radius:999px;background:#f9fbf8;color:#164c37;font-weight:800;font-size:14px;
        line-height:1.45;animation:lxBfBorderPulse 1.8s ease-in-out infinite}
      .lx-bf-countdown{margin:8px 0 4px;color:#225440;font-size:13px;font-weight:700}
      .lx-bf-countdown strong{font-variant-numeric:tabular-nums;font-size:16px;letter-spacing:.05em}
      .lx-bf-exclusion{display:block;font-size:11.5px;color:#66756b;margin:5px 0 0}
      @keyframes lxBfBorderPulse{
        0%,100%{border-color:#d5a92d;box-shadow:0 0 2px rgba(244,191,54,.18)}
        50%{border-color:#ffd967;box-shadow:0 0 13px 3px rgba(241,189,49,.65)}
      }
      @media(prefers-reduced-motion:reduce){.lx-bf-badge{animation:none}}
      .lx-bf-status[hidden]{display:none!important}
    `;
    document.head.appendChild(style);
  }
  window.LatamBfShowCoupon = (host,percent,expiry,onExpire)=>{
    if(!host)return;
    if(host._lxCouponTicker)clearInterval(host._lxCouponTicker);
    host._lxCouponTicker=null;host.replaceChildren();
    const limit=Date.parse(String(expiry||''));
    if(!(percent>0)||!Number.isFinite(limit)){host.hidden=true;return;}
    host.hidden=false;host.classList.add('lx-bf-status');
    const badge=document.createElement('div');badge.className='lx-bf-badge';
    badge.textContent='Descuento del '+percent+'% aplicado';
    const timer=document.createElement('div');timer.className='lx-bf-countdown';
    timer.append('Cupón caduca en ');
    const number=document.createElement('strong');timer.append(number);
    const note=document.createElement('small');note.className='lx-bf-exclusion';
    note.textContent='(No aplica para vuelos y extras)';
    host.append(badge,timer,note);
    const tick=()=>{
      const sec=Math.max(0,Math.ceil((limit-Date.now())/1000));
      const h=String(Math.floor(sec/3600)).padStart(2,'0');
      const m=String(Math.floor((sec%3600)/60)).padStart(2,'0');
      const ss=String(sec%60).padStart(2,'0');
      number.textContent=h+':'+m+':'+ss;
      if(!sec){
        clearInterval(host._lxCouponTicker);host._lxCouponTicker=null;
        host.replaceChildren();host.hidden=true;
        if(typeof onExpire==='function')onExpire();
      }
    };
    tick();
    if(!host.hidden)host._lxCouponTicker=setInterval(tick,1000);
  };
  // Fecha y porcentaje se validan únicamente en Apps Script.
  window.LatamBfCouponQuote = async (code,date) => {
    if(!date)throw new Error('Selecciona la fecha del viaje antes de aplicar el cupón.');
    const cfg=await fetch(BASE+'assets/data/catalog.json',{cache:'no-store'}).then(r=>{
      if(!r.ok)throw new Error('No fue posible consultar la promoción.');
      return r.json();
    });
    const endpoint=String(cfg?.booking?.endpoint||'');
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint))
      throw new Error('La validación de cupones no está disponible.');
    return new Promise((resolve,reject)=>{
      const name='__latamBf_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,14);
      const script=document.createElement('script');let finished=false;
      const done=(err,data)=>{if(finished)return;finished=true;clearTimeout(timer);script.remove();delete window[name];err?reject(err):resolve(data);};
      window[name]=result=>result?.ok&&Number(result.percent)>0&&Number(result.percent)<=50?
        done(null,{percent:Number(result.percent),expiresAt:String(result.expiresAt||'')}):
        done(new Error(result?.error||'Cupón no disponible para esta reserva.'));
      const timer=setTimeout(()=>done(new Error('No se pudo verificar el cupón. Inténtalo de nuevo.')),10000);
      script.onerror=()=>done(new Error('No se pudo conectar con la validación del cupón.'));
      script.src=endpoint+'?'+new URLSearchParams({action:'bf_coupon_quote',code:String(code||'').trim().toUpperCase(),date,callback:name,_:String(Date.now())});
      document.head.appendChild(script);
    });
  };
  const T = (text) => window.LatamI18n?.t ? window.LatamI18n.t(text) : text;
  const applyI18n = (root) => { try { window.LatamI18n?.apply?.(root); } catch (_) {} };
  const trigger = $('[data-book]');
  if (!trigger) return;

  const parseJSON = (value, fallback) => {
    try { return value ? JSON.parse(value) : fallback; }
    catch (error) { console.warn('[booking] JSON inválido', error); return fallback; }
  };
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[char]));
  const round2 = (value) => Math.round(Number(value) * 100) / 100;
  const money = (value) => `USD ${Number(value).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const assetURL = (path) => {
    const value = String(path || '').trim();
    if (!value) return '';
    if (/^(?:https?:)?\/\//i.test(value) || value.startsWith('/') || value.startsWith('data:') || value.startsWith('blob:')) return value;
    return `${BASE}${value.replace(/^\.?\//, '')}`;
  };
  const languageIsEnglish = () => document.documentElement.lang === 'en';
  const hotelStarsText = (label, english = languageIsEnglish()) => String(label || '').replace(/([1-5])\s*[★*]/g, (_,n) => english ? ({1:'one star',2:'two stars',3:'three stars',4:'four stars',5:'five stars'}[n]) : ({1:'una estrella',2:'dos estrellas',3:'tres estrellas',4:'cuatro estrellas',5:'cinco estrellas'}[n]));
  const tierHotels = (tier, english = languageIsEnglish()) => {
    const translated = english && Array.isArray(tier?.hotelsEn) ? tier.hotelsEn : null;
    return translated || (Array.isArray(tier?.hotels) ? tier.hotels : []);
  };
  const tierOptionLabel = (tier, english = languageIsEnglish()) => {
    if (!tier) return '';
    const explicit = english ? tier.optionLabelEn : tier.optionLabel;
    if (explicit) return hotelStarsText(explicit, english);
    const category = hotelStarsText(english ? (tier.starsEn || tier.stars || '') : (tier.stars || ''), english);
    const hotels = tierHotels(tier, english);
    const name = hotels.length === 1
      ? hotels[0]
      : (english ? (tier.nameEn || tier.name || '') : (tier.name || ''));
    return [category, name].filter(Boolean).join(' · ');
  };

  const COUNTRIES = [
    [
        "Afganistán",
        "Afghanistan"
    ],
    [
        "Albania",
        "Albania"
    ],
    [
        "Alemania",
        "Germany"
    ],
    [
        "Andorra",
        "Andorra"
    ],
    [
        "Angola",
        "Angola"
    ],
    [
        "Anguila",
        "Anguilla"
    ],
    [
        "Antigua y Barbuda",
        "Antigua & Barbuda"
    ],
    [
        "Antártida",
        "Antarctica"
    ],
    [
        "Arabia Saudí",
        "Saudi Arabia"
    ],
    [
        "Argelia",
        "Algeria"
    ],
    [
        "Argentina",
        "Argentina"
    ],
    [
        "Armenia",
        "Armenia"
    ],
    [
        "Aruba",
        "Aruba"
    ],
    [
        "Australia",
        "Australia"
    ],
    [
        "Austria",
        "Austria"
    ],
    [
        "Azerbaiyán",
        "Azerbaijan"
    ],
    [
        "Bahamas",
        "Bahamas"
    ],
    [
        "Bangladés",
        "Bangladesh"
    ],
    [
        "Barbados",
        "Barbados"
    ],
    [
        "Baréin",
        "Bahrain"
    ],
    [
        "Belice",
        "Belize"
    ],
    [
        "Benín",
        "Benin"
    ],
    [
        "Bermudas",
        "Bermuda"
    ],
    [
        "Bielorrusia",
        "Belarus"
    ],
    [
        "Bolivia",
        "Bolivia"
    ],
    [
        "Bosnia y Herzegovina",
        "Bosnia & Herzegovina"
    ],
    [
        "Botsuana",
        "Botswana"
    ],
    [
        "Brasil",
        "Brazil"
    ],
    [
        "Brunéi",
        "Brunei"
    ],
    [
        "Bulgaria",
        "Bulgaria"
    ],
    [
        "Burkina Faso",
        "Burkina Faso"
    ],
    [
        "Burundi",
        "Burundi"
    ],
    [
        "Bután",
        "Bhutan"
    ],
    [
        "Bélgica",
        "Belgium"
    ],
    [
        "Cabo Verde",
        "Cape Verde"
    ],
    [
        "Camboya",
        "Cambodia"
    ],
    [
        "Camerún",
        "Cameroon"
    ],
    [
        "Canadá",
        "Canada"
    ],
    [
        "Canarias",
        "Canary Islands"
    ],
    [
        "Caribe neerlandés",
        "Caribbean Netherlands"
    ],
    [
        "Catar",
        "Qatar"
    ],
    [
        "Ceuta y Melilla",
        "Ceuta & Melilla"
    ],
    [
        "Chad",
        "Chad"
    ],
    [
        "Chequia",
        "Czechia"
    ],
    [
        "Chile",
        "Chile"
    ],
    [
        "China",
        "China"
    ],
    [
        "Chipre",
        "Cyprus"
    ],
    [
        "Ciudad del Vaticano",
        "Vatican City"
    ],
    [
        "Colombia",
        "Colombia"
    ],
    [
        "Comoras",
        "Comoros"
    ],
    [
        "Congo",
        "Congo - Brazzaville"
    ],
    [
        "Corea del Norte",
        "North Korea"
    ],
    [
        "Corea del Sur",
        "South Korea"
    ],
    [
        "Costa Rica",
        "Costa Rica"
    ],
    [
        "Croacia",
        "Croatia"
    ],
    [
        "Cuba",
        "Cuba"
    ],
    [
        "Curazao",
        "Curaçao"
    ],
    [
        "Côte d’Ivoire",
        "Côte d’Ivoire"
    ],
    [
        "Diego García",
        "Diego Garcia"
    ],
    [
        "Dinamarca",
        "Denmark"
    ],
    [
        "Dominica",
        "Dominica"
    ],
    [
        "Ecuador",
        "Ecuador"
    ],
    [
        "Egipto",
        "Egypt"
    ],
    [
        "El Salvador",
        "El Salvador"
    ],
    [
        "Emiratos Árabes Unidos",
        "United Arab Emirates"
    ],
    [
        "Eritrea",
        "Eritrea"
    ],
    [
        "Eslovaquia",
        "Slovakia"
    ],
    [
        "Eslovenia",
        "Slovenia"
    ],
    [
        "España",
        "Spain"
    ],
    [
        "Estados Unidos",
        "United States"
    ],
    [
        "Estonia",
        "Estonia"
    ],
    [
        "Esuatini",
        "Eswatini"
    ],
    [
        "Etiopía",
        "Ethiopia"
    ],
    [
        "Filipinas",
        "Philippines"
    ],
    [
        "Finlandia",
        "Finland"
    ],
    [
        "Fiyi",
        "Fiji"
    ],
    [
        "Francia",
        "France"
    ],
    [
        "Gabón",
        "Gabon"
    ],
    [
        "Gambia",
        "Gambia"
    ],
    [
        "Georgia",
        "Georgia"
    ],
    [
        "Ghana",
        "Ghana"
    ],
    [
        "Gibraltar",
        "Gibraltar"
    ],
    [
        "Granada",
        "Grenada"
    ],
    [
        "Grecia",
        "Greece"
    ],
    [
        "Groenlandia",
        "Greenland"
    ],
    [
        "Guadalupe",
        "Guadeloupe"
    ],
    [
        "Guam",
        "Guam"
    ],
    [
        "Guatemala",
        "Guatemala"
    ],
    [
        "Guayana Francesa",
        "French Guiana"
    ],
    [
        "Guernesey",
        "Guernsey"
    ],
    [
        "Guinea",
        "Guinea"
    ],
    [
        "Guinea Ecuatorial",
        "Equatorial Guinea"
    ],
    [
        "Guinea-Bisáu",
        "Guinea-Bissau"
    ],
    [
        "Guyana",
        "Guyana"
    ],
    [
        "Haití",
        "Haiti"
    ],
    [
        "Honduras",
        "Honduras"
    ],
    [
        "Hungría",
        "Hungary"
    ],
    [
        "India",
        "India"
    ],
    [
        "Indonesia",
        "Indonesia"
    ],
    [
        "Irak",
        "Iraq"
    ],
    [
        "Irlanda",
        "Ireland"
    ],
    [
        "Irán",
        "Iran"
    ],
    [
        "Isla Bouvet",
        "Bouvet Island"
    ],
    [
        "Isla Clipperton",
        "Clipperton Island"
    ],
    [
        "Isla Norfolk",
        "Norfolk Island"
    ],
    [
        "Isla de Man",
        "Isle of Man"
    ],
    [
        "Isla de Navidad",
        "Christmas Island"
    ],
    [
        "Isla de la Ascensión",
        "Ascension Island"
    ],
    [
        "Islandia",
        "Iceland"
    ],
    [
        "Islas Aland",
        "Åland Islands"
    ],
    [
        "Islas Caimán",
        "Cayman Islands"
    ],
    [
        "Islas Cocos",
        "Cocos (Keeling) Islands"
    ],
    [
        "Islas Cook",
        "Cook Islands"
    ],
    [
        "Islas Feroe",
        "Faroe Islands"
    ],
    [
        "Islas Georgia del Sur y Sandwich del Sur",
        "South Georgia & South Sandwich Islands"
    ],
    [
        "Islas Heard y McDonald",
        "Heard & McDonald Islands"
    ],
    [
        "Islas Malvinas",
        "Falkland Islands"
    ],
    [
        "Islas Marianas del Norte",
        "Northern Mariana Islands"
    ],
    [
        "Islas Marshall",
        "Marshall Islands"
    ],
    [
        "Islas Pitcairn",
        "Pitcairn Islands"
    ],
    [
        "Islas Salomón",
        "Solomon Islands"
    ],
    [
        "Islas Turcas y Caicos",
        "Turks & Caicos Islands"
    ],
    [
        "Islas Vírgenes Británicas",
        "British Virgin Islands"
    ],
    [
        "Islas Vírgenes de EE. UU.",
        "U.S. Virgin Islands"
    ],
    [
        "Islas menores alejadas de EE. UU.",
        "U.S. Outlying Islands"
    ],
    [
        "Israel",
        "Israel"
    ],
    [
        "Italia",
        "Italy"
    ],
    [
        "Jamaica",
        "Jamaica"
    ],
    [
        "Japón",
        "Japan"
    ],
    [
        "Jersey",
        "Jersey"
    ],
    [
        "Jordania",
        "Jordan"
    ],
    [
        "Kazajistán",
        "Kazakhstan"
    ],
    [
        "Kenia",
        "Kenya"
    ],
    [
        "Kirguistán",
        "Kyrgyzstan"
    ],
    [
        "Kiribati",
        "Kiribati"
    ],
    [
        "Kosovo",
        "Kosovo"
    ],
    [
        "Kuwait",
        "Kuwait"
    ],
    [
        "Laos",
        "Laos"
    ],
    [
        "Lesoto",
        "Lesotho"
    ],
    [
        "Letonia",
        "Latvia"
    ],
    [
        "Liberia",
        "Liberia"
    ],
    [
        "Libia",
        "Libya"
    ],
    [
        "Liechtenstein",
        "Liechtenstein"
    ],
    [
        "Lituania",
        "Lithuania"
    ],
    [
        "Luxemburgo",
        "Luxembourg"
    ],
    [
        "Líbano",
        "Lebanon"
    ],
    [
        "Macedonia del Norte",
        "North Macedonia"
    ],
    [
        "Madagascar",
        "Madagascar"
    ],
    [
        "Malasia",
        "Malaysia"
    ],
    [
        "Malaui",
        "Malawi"
    ],
    [
        "Maldivas",
        "Maldives"
    ],
    [
        "Mali",
        "Mali"
    ],
    [
        "Malta",
        "Malta"
    ],
    [
        "Marruecos",
        "Morocco"
    ],
    [
        "Martinica",
        "Martinique"
    ],
    [
        "Mauricio",
        "Mauritius"
    ],
    [
        "Mauritania",
        "Mauritania"
    ],
    [
        "Mayotte",
        "Mayotte"
    ],
    [
        "Micronesia",
        "Micronesia"
    ],
    [
        "Moldavia",
        "Moldova"
    ],
    [
        "Mongolia",
        "Mongolia"
    ],
    [
        "Montenegro",
        "Montenegro"
    ],
    [
        "Montserrat",
        "Montserrat"
    ],
    [
        "Mozambique",
        "Mozambique"
    ],
    [
        "Myanmar (Birmania)",
        "Myanmar (Burma)"
    ],
    [
        "México",
        "Mexico"
    ],
    [
        "Mónaco",
        "Monaco"
    ],
    [
        "Naciones Unidas",
        "United Nations"
    ],
    [
        "Namibia",
        "Namibia"
    ],
    [
        "Nauru",
        "Nauru"
    ],
    [
        "Nepal",
        "Nepal"
    ],
    [
        "Nicaragua",
        "Nicaragua"
    ],
    [
        "Nigeria",
        "Nigeria"
    ],
    [
        "Niue",
        "Niue"
    ],
    [
        "Noruega",
        "Norway"
    ],
    [
        "Nueva Caledonia",
        "New Caledonia"
    ],
    [
        "Nueva Zelanda",
        "New Zealand"
    ],
    [
        "Níger",
        "Niger"
    ],
    [
        "Omán",
        "Oman"
    ],
    [
        "Pakistán",
        "Pakistan"
    ],
    [
        "Palaos",
        "Palau"
    ],
    [
        "Panamá",
        "Panama"
    ],
    [
        "Papúa Nueva Guinea",
        "Papua New Guinea"
    ],
    [
        "Paraguay",
        "Paraguay"
    ],
    [
        "Países Bajos",
        "Netherlands"
    ],
    [
        "Perú",
        "Peru"
    ],
    [
        "Polinesia Francesa",
        "French Polynesia"
    ],
    [
        "Polonia",
        "Poland"
    ],
    [
        "Portugal",
        "Portugal"
    ],
    [
        "Pseudoacentos",
        "Pseudo-Accents"
    ],
    [
        "Pseudobidi",
        "Pseudo-Bidi"
    ],
    [
        "Puerto Rico",
        "Puerto Rico"
    ],
    [
        "RAE de Hong Kong (China)",
        "Hong Kong SAR China"
    ],
    [
        "RAE de Macao (China)",
        "Macao SAR China"
    ],
    [
        "Región desconocida",
        "Unknown Region"
    ],
    [
        "Reino Unido",
        "United Kingdom"
    ],
    [
        "República Centroafricana",
        "Central African Republic"
    ],
    [
        "República Democrática del Congo",
        "Congo - Kinshasa"
    ],
    [
        "República Dominicana",
        "Dominican Republic"
    ],
    [
        "Reunión",
        "Réunion"
    ],
    [
        "Ruanda",
        "Rwanda"
    ],
    [
        "Rumanía",
        "Romania"
    ],
    [
        "Rusia",
        "Russia"
    ],
    [
        "Samoa",
        "Samoa"
    ],
    [
        "Samoa Americana",
        "American Samoa"
    ],
    [
        "San Bartolomé",
        "St. Barthélemy"
    ],
    [
        "San Cristóbal y Nieves",
        "St. Kitts & Nevis"
    ],
    [
        "San Marino",
        "San Marino"
    ],
    [
        "San Martín",
        "St. Martin"
    ],
    [
        "San Pedro y Miquelón",
        "St. Pierre & Miquelon"
    ],
    [
        "San Vicente y las Granadinas",
        "St. Vincent & Grenadines"
    ],
    [
        "Santa Elena",
        "St. Helena"
    ],
    [
        "Santa Lucía",
        "St. Lucia"
    ],
    [
        "Santo Tomé y Príncipe",
        "São Tomé & Príncipe"
    ],
    [
        "Senegal",
        "Senegal"
    ],
    [
        "Serbia",
        "Serbia"
    ],
    [
        "Seychelles",
        "Seychelles"
    ],
    [
        "Sierra Leona",
        "Sierra Leone"
    ],
    [
        "Singapur",
        "Singapore"
    ],
    [
        "Sint Maarten",
        "Sint Maarten"
    ],
    [
        "Siria",
        "Syria"
    ],
    [
        "Somalia",
        "Somalia"
    ],
    [
        "Sri Lanka",
        "Sri Lanka"
    ],
    [
        "Sudáfrica",
        "South Africa"
    ],
    [
        "Sudán",
        "Sudan"
    ],
    [
        "Sudán del Sur",
        "South Sudan"
    ],
    [
        "Suecia",
        "Sweden"
    ],
    [
        "Suiza",
        "Switzerland"
    ],
    [
        "Surinam",
        "Suriname"
    ],
    [
        "Svalbard y Jan Mayen",
        "Svalbard & Jan Mayen"
    ],
    [
        "Sáhara Occidental",
        "Western Sahara"
    ],
    [
        "Tailandia",
        "Thailand"
    ],
    [
        "Taiwán",
        "Taiwan"
    ],
    [
        "Tanzania",
        "Tanzania"
    ],
    [
        "Tayikistán",
        "Tajikistan"
    ],
    [
        "Territorio Británico del Océano Índico",
        "British Indian Ocean Territory"
    ],
    [
        "Territorios Australes Franceses",
        "French Southern Territories"
    ],
    [
        "Territorios Palestinos",
        "Palestinian Territories"
    ],
    [
        "Territorios alejados de Oceanía",
        "Outlying Oceania"
    ],
    [
        "Timor-Leste",
        "Timor-Leste"
    ],
    [
        "Togo",
        "Togo"
    ],
    [
        "Tokelau",
        "Tokelau"
    ],
    [
        "Tonga",
        "Tonga"
    ],
    [
        "Trinidad y Tobago",
        "Trinidad & Tobago"
    ],
    [
        "Tristán de Acuña",
        "Tristan da Cunha"
    ],
    [
        "Turkmenistán",
        "Turkmenistan"
    ],
    [
        "Turquía",
        "Türkiye"
    ],
    [
        "Tuvalu",
        "Tuvalu"
    ],
    [
        "Túnez",
        "Tunisia"
    ],
    [
        "Ucrania",
        "Ukraine"
    ],
    [
        "Uganda",
        "Uganda"
    ],
    [
        "Unión Europea",
        "European Union"
    ],
    [
        "Uruguay",
        "Uruguay"
    ],
    [
        "Uzbekistán",
        "Uzbekistan"
    ],
    [
        "Vanuatu",
        "Vanuatu"
    ],
    [
        "Venezuela",
        "Venezuela"
    ],
    [
        "Vietnam",
        "Vietnam"
    ],
    [
        "Wallis y Futuna",
        "Wallis & Futuna"
    ],
    [
        "Yemen",
        "Yemen"
    ],
    [
        "Yibuti",
        "Djibouti"
    ],
    [
        "Zambia",
        "Zambia"
    ],
    [
        "Zimbabue",
        "Zimbabwe"
    ],
    [
        "zona del euro",
        "Eurozone"
    ]
];

  const PRODUCT = {
    slug: trigger.dataset.book,
    quoteOnly: trigger.dataset.bookQuoteOnly==='true',
    kind: trigger.dataset.bookKind || 'experience',
    title: trigger.dataset.bookTitle || '',
    price: Number(trigger.dataset.bookPrice || 0),
    country: trigger.dataset.bookCountry || '',
    duration: trigger.dataset.bookDuration || '',
    tiers: parseJSON(trigger.dataset.bookTiers, []),
    departures: parseJSON(trigger.dataset.bookDepartures, []),
    childFactor: Number(trigger.dataset.bookChildFactor || (trigger.dataset.bookKind === 'package' ? 0.70 : 0.75)),
    childMinAge: Number(trigger.dataset.bookChildMinAge || 0),
    languages: parseJSON(trigger.dataset.bookLanguages, null)
  };

  const isSingleDayExperience=PRODUCT.kind==='experience' &&
    !/\b(?:[2-9]|[1-9][0-9]+)\s*(?:d[ií]as?|d(?:\/\d+n)?)(?=\b|\/)/i.test(PRODUCT.duration);
  let CONFIG = null;
  let step = 1;
  let paypalButtons = null;
  let paymentInProgress = false;
  const state = {
    date: '', departureTime: PRODUCT.departures[0] || '', adults: 2, children: 0,
    travelers: 2, tier: PRODUCT.tiers[0]?.code || null, occupancy: 'double',
    holder: {}, passengers: [], adultUnit: PRODUCT.price, childUnit: round2(PRODUCT.price * PRODUCT.childFactor),
    total: 0, due: 0, mode: 'completo', requestKey: '', pickupAddress: '', pickupStatus: 'pending_validation', paymentMethod: 'pay_on_tour', flightQuote: null, customHotel: '', hotelAlternative: null, hotelSupplement: 0, roomPlan: '', hotelQuotePending: false, couponCode: '', couponPercent: 0, couponExpiresAt:'', discountAmount: 0
  };

  // El punto de recojo de experiencias se indica ahora en la ficha y no en el modal.
  const pickupNotice='La dirección solicitada o punto de encuentro debe ser confirmado por el operador. No garantiza cobertura ni traslado incluido.';

  let experiencePickupPanel=null;
  function setupExperiencePickup(){
    if(!isSingleDayExperience)return;
    const aside=trigger.closest('.product-booking-card,.tour-booking-card')||trigger.parentElement;
    const anchor=trigger.closest('.cta-stack')||trigger;
    if(!aside||!anchor||document.getElementById('lxExperiencePickup'))return;
    const wrapper=document.createElement('section');
    wrapper.id='lxExperiencePickup';wrapper.className='lx-experience-pickup';
    wrapper.innerHTML='<h3>¿Dónde prefieres el recojo?</h3>'+
     '<label for="lxExperiencePickupInput">Hotel, Airbnb o dirección completa</label>'+
     '<textarea id="lxExperiencePickupInput" rows="2" maxlength="400" placeholder="Escribe el alojamiento y su dirección"></textarea>'+
     '<label class="lx-experience-pickup-meeting"><input id="lxExperienceMeeting" type="checkbox"> Prefiero el punto de encuentro del tour</label>'+
     '<small>Confirmaremos si el servicio dispone de recojo en tu zona; si no, te indicaremos el punto de encuentro.</small>'+
     '<p id="lxExperiencePickupError" role="alert" hidden>Indica tu dirección o marca que prefieres el punto de encuentro.</p>';
    anchor.before(wrapper);experiencePickupPanel=wrapper;
    const input=wrapper.querySelector('#lxExperiencePickupInput'),check=wrapper.querySelector('#lxExperienceMeeting');
    const error=wrapper.querySelector('#lxExperiencePickupError');
    // Solo los productos que lo solicitan inician con punto de encuentro; se puede cambiar.
    if(trigger.dataset.bookDefaultMeeting==='true'){
      check.checked=true;input.disabled=true;
    }
    input.addEventListener('input',()=>{if(input.value.trim())error.hidden=true});
    check.addEventListener('change',()=>{
      input.disabled=check.checked;error.hidden=true;
      if(!check.checked)input.focus();
    });
  }
  function pickupFromPage(){
    if(!isSingleDayExperience)return '';
    const panel=experiencePickupPanel||document.getElementById('lxExperiencePickup');
    if(!panel)return '';
    if(panel.querySelector('#lxExperienceMeeting')?.checked)return 'Punto de encuentro indicado por el operador (por confirmar)';
    return String(panel.querySelector('#lxExperiencePickupInput')?.value||'').trim().slice(0,400);
  }
  function validatePickupOnPage(){
    if(!isSingleDayExperience)return true;
    const panel=experiencePickupPanel||document.getElementById('lxExperiencePickup');
    if(!panel)return true;
    if(pickupFromPage())return true;
    const error=panel.querySelector('#lxExperiencePickupError');if(error)error.hidden=false;
    panel.scrollIntoView({behavior:'smooth',block:'center'});
    panel.querySelector('#lxExperiencePickupInput')?.focus();return false;
  }
    // Pagos sujetos a tarifas verificadas en el backend; los productos de cotización solo registran solicitud.
  const onlineConfigured = () => Boolean(!PRODUCT.quoteOnly &&
    (PRODUCT.slug!=='desierto-atacama-premium-5d4n'||(state.adults>=1&&state.adults<=2&&state.children===0)) &&
    CONFIG?.paypalEnabled === true &&
    CONFIG?.paypalClientId && !String(CONFIG.paypalClientId).startsWith('PEGAR_AQUI') &&
    /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(CONFIG?.endpoint||'') &&
    CONFIG.currency==='USD');

  // Prefijos internacionales, con países y territorios. +51 seleccionado por defecto.
  const PHONE_COUNTRIES = [["Afganistán","+93","AF"],["Albania","+355","AL"],["Alemania","+49","DE"],["Angola","+244","AO"],["Anguila","+1264","AI"],["Antigua y Barbuda","+1268","AG"],["Arabia Saudí","+966","SA"],["Argelia","+213","DZ"],["Argentina","+54","AR"],["Armenia","+374","AM"],["Aruba","+297","AW"],["Australia","+61","AU"],["Austria","+43","AT"],["Azerbaiyán","+994","AZ"],["Bahamas","+1242","BS"],["Bangladés","+880","BD"],["Barbados","+1246","BB"],["Baréin","+973","BH"],["Belice","+501","BZ"],["Benín","+229","BJ"],["Bermudas","+1441","BM"],["Bielorrusia","+375","BY"],["Bolivia","+591","BO"],["Bosnia y Herzegovina","+387","BA"],["Botsuana","+267","BW"],["Brasil","+55","BR"],["Brunéi","+673","BN"],["Bulgaria","+359","BG"],["Burkina Faso","+226","BF"],["Burundi","+257","BI"],["Bután","+975","BT"],["Bélgica","+32","BE"],["Cabo Verde","+238","CV"],["Camboya","+855","KH"],["Camerún","+237","CM"],["Canadá","+1","CA"],["Catar","+974","QA"],["Chad","+235","TD"],["Chequia","+420","CZ"],["Chile","+56","CL"],["China","+86","CN"],["Chipre","+357","CY"],["Colombia","+57","CO"],["Comoras","+269","KM"],["Congo","+242","CG"],["Corea del Norte","+850","KP"],["Corea del Sur","+82","KR"],["Costa Rica","+506","CR"],["Croacia","+385","HR"],["Cuba","+53","CU"],["Côte d’Ivoire","+225","CI"],["Dinamarca","+45","DK"],["Dominica","+1767","DM"],["Ecuador","+593","EC"],["Egipto","+20","EG"],["El Salvador","+503","SV"],["Emiratos Árabes Unidos","+971","AE"],["Eritrea","+291","ER"],["Eslovaquia","+421","SK"],["Eslovenia","+386","SI"],["España","+34","ES"],["Estados Unidos","+1","US"],["Estonia","+372","EE"],["Esuatini","+268","SZ"],["Etiopía","+251","ET"],["Filipinas","+63","PH"],["Finlandia","+358","FI"],["Fiyi","+679","FJ"],["Francia","+33","FR"],["Gabón","+241","GA"],["Gambia","+220","GM"],["Georgia","+995","GE"],["Ghana","+233","GH"],["Gibraltar","+350","GI"],["Granada","+1473","GD"],["Grecia","+30","GR"],["Groenlandia","+299","GL"],["Guadalupe","+590","GP"],["Guam","+1671","GU"],["Guatemala","+502","GT"],["Guayana Francesa","+594","GF"],["Guernesey","+44","GG"],["Guinea","+224","GN"],["Guinea Ecuatorial","+240","GQ"],["Guinea-Bisáu","+245","GW"],["Guyana","+592","GY"],["Haití","+509","HT"],["Honduras","+504","HN"],["Hungría","+36","HU"],["India","+91","IN"],["Indonesia","+62","ID"],["Irak","+964","IQ"],["Irlanda","+353","IE"],["Irán","+98","IR"],["Isla de Man","+44","IM"],["Isla de Navidad","+61","CX"],["Isla Norfolk","+672","NF"],["Islandia","+354","IS"],["Islas Caimán","+1345","KY"],["Islas Cocos","+61","CC"],["Islas Cook","+682","CK"],["Islas Feroe","+298","FO"],["Islas Georgia del Sur y Sandwich del Sur","+500","GS"],["Islas Malvinas","+500","FK"],["Islas Marianas del Norte","+1670","MP"],["Islas Marshall","+692","MH"],["Islas Pitcairn","+64","PN"],["Islas Salomón","+677","SB"],["Israel","+972","IL"],["Italia","+39","IT"],["Jamaica","+1876","JM"],["Japón","+81","JP"],["Jersey","+44","JE"],["Jordania","+962","JO"],["Kazajistán","+76","KZ"],["Kenia","+254","KE"],["Kirguistán","+996","KG"],["Kiribati","+686","KI"],["Kuwait","+965","KW"],["Laos","+856","LA"],["Lesoto","+266","LS"],["Letonia","+371","LV"],["Liberia","+231","LR"],["Libia","+218","LY"],["Liechtenstein","+423","LI"],["Lituania","+370","LT"],["Luxemburgo","+352","LU"],["Líbano","+961","LB"],["Macedonia del Norte","+389","MK"],["Madagascar","+261","MG"],["Malasia","+60","MY"],["Malaui","+265","MW"],["Maldivas","+960","MV"],["Mali","+223","ML"],["Malta","+356","MT"],["Marruecos","+212","MA"],["Martinica","+596","MQ"],["Mauricio","+230","MU"],["Mauritania","+222","MR"],["Mayotte","+262","YT"],["Micronesia","+691","FM"],["Moldavia","+373","MD"],["Mongolia","+976","MN"],["Montserrat","+1664","MS"],["Mozambique","+258","MZ"],["México","+52","MX"],["Mónaco","+377","MC"],["Namibia","+264","NA"],["Nauru","+674","NR"],["Nepal","+977","NP"],["Nicaragua","+505","NI"],["Nigeria","+234","NG"],["Niue","+683","NU"],["Noruega","+47","NO"],["Nueva Caledonia","+687","NC"],["Nueva Zelanda","+64","NZ"],["Níger","+227","NE"],["Omán","+968","OM"],["Pakistán","+92","PK"],["Palaos","+680","PW"],["Panamá","+507","PA"],["Papúa Nueva Guinea","+675","PG"],["Paraguay","+595","PY"],["Países Bajos","+31","NL"],["Perú","+51","PE"],["Polinesia Francesa","+689","PF"],["Polonia","+48","PL"],["Portugal","+351","PT"],["Puerto Rico","+1787","PR"],["RAE de Hong Kong (China)","+852","HK"],["RAE de Macao (China)","+853","MO"],["Reino Unido","+44","GB"],["República Centroafricana","+236","CF"],["República Democrática del Congo","+243","CD"],["República Dominicana","+1809","DO"],["Reunión","+262","RE"],["Ruanda","+250","RW"],["Rumanía","+40","RO"],["Rusia","+7","RU"],["Samoa","+685","WS"],["Samoa Americana","+1684","AS"],["San Cristóbal y Nieves","+1869","KN"],["San Marino","+378","SM"],["San Pedro y Miquelón","+508","PM"],["San Vicente y las Granadinas","+1784","VC"],["Santa Elena","+290","SH"],["Santa Lucía","+1758","LC"],["Santo Tomé y Príncipe","+239","ST"],["Senegal","+221","SN"],["Serbia","+381","RS"],["Seychelles","+248","SC"],["Sierra Leona","+232","SL"],["Singapur","+65","SG"],["Siria","+963","SY"],["Somalia","+252","SO"],["Sri Lanka","+94","LK"],["Sudáfrica","+27","ZA"],["Sudán","+249","SD"],["Sudán del Sur","+211","SS"],["Suecia","+46","SE"],["Suiza","+41","CH"],["Surinam","+597","SR"],["Svalbard y Jan Mayen","+4779","SJ"],["Sáhara Occidental","+212","EH"],["Tailandia","+66","TH"],["Taiwán","+886","TW"],["Tanzania","+255","TZ"],["Tayikistán","+992","TJ"],["Territorio Británico del Océano Índico","+246","IO"],["Timor-Leste","+670","TL"],["Togo","+228","TG"],["Tokelau","+690","TK"],["Tonga","+676","TO"],["Trinidad y Tobago","+1868","TT"],["Turkmenistán","+993","TM"],["Turquía","+90","TR"],["Tuvalu","+688","TV"],["Túnez","+216","TN"],["Ucrania","+380","UA"],["Uganda","+256","UG"],["Uruguay","+598","UY"],["Uzbekistán","+998","UZ"],["Vanuatu","+678","VU"],["Venezuela","+58","VE"],["Vietnam","+84","VN"],["Wallis y Futuna","+681","WF"],["Yemen","+967","YE"],["Yibuti","+253","DJ"],["Zambia","+260","ZM"],["Zimbabue","+263","ZW"]];
  const flagOf = (iso) => /^[A-Z]{2}$/.test(iso) ? [...iso].map(char => String.fromCodePoint(127397 + char.charCodeAt(0))).join('') : '🌐';
  const phoneCodeOptions = () => PHONE_COUNTRIES.map(([country, dial, iso]) =>
    `<option value="${escapeHTML(dial)}" ${iso === 'PE' ? 'selected' : ''}>${flagOf(iso)} ${escapeHTML(dial)} · ${escapeHTML(country)}</option>`
  ).join('');

  const nationalityOptions = () => `<option value="" data-en="Select a nationality">Selecciona una nacionalidad</option>${COUNTRIES.map(([es, en]) => `<option value="${escapeHTML(es)}" data-en="${escapeHTML(en)}">${escapeHTML(es)}</option>`).join('')}`;
  const numberOptions = (min, max, selected) => Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => `<option value="${n}" ${n === selected ? 'selected' : ''}>${n}</option>`).join('');

  const isoDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const parseISODate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const bookingLocale = () => document.documentElement.lang === 'en' ? 'en-US' : 'es-PE';
  const formatBookingDate = (value, options = { day: '2-digit', month: 'long', year: 'numeric' }) => {
    const date = parseISODate(value);
    return date ? new Intl.DateTimeFormat(bookingLocale(), options).format(date) : '';
  };
  const ageOnTravelDate = (birthValue) => {
    const birth = parseISODate(birthValue);
    const travel = parseISODate($('#bkDate')?.value || state.date);
    if (!birth || !travel || birth > travel) return null;
    let age = travel.getFullYear() - birth.getFullYear();
    const beforeBirthday = travel.getMonth() < birth.getMonth() || (travel.getMonth() === birth.getMonth() && travel.getDate() < birth.getDate());
    if (beforeBirthday) age -= 1;
    return age >= 0 ? age : null;
  };

  function getTier() {
    return PRODUCT.tiers.find((tier) => tier.code === state.tier) || PRODUCT.tiers[0] || null;
  }

  function selectedAdultPrice() {
    const tier = getTier();
    if (!tier) return PRODUCT.price;
    const occupancyPrices = tier.occupancyPrices || {};
    return Number(occupancyPrices[state.occupancy] ?? tier.pricePerPerson ?? PRODUCT.price);
  }

  function calculateCharge(total) {
    // Cobro único por el 100% de la reserva. No aceptar depósitos parciales.
    return {due:round2(total),mode:'completo'};
  }

  function recalculate() {
    state.travelers = state.adults + state.children;
    state.adultUnit = round2(selectedAdultPrice());
    state.childUnit = round2(state.adultUnit * PRODUCT.childFactor);
    // Una oferta hotelera solo es válida para las mismas fechas y la misma ocupación.
    if(state.customHotel&&state.hotelAlternative&&(
      state.hotelAlternative.checkIn!==state.date||
      Number(state.hotelAlternative.adults)!==state.adults||
      Number(state.hotelAlternative.children)!==state.children)){
      state.customHotel='';state.hotelAlternative=null;state.hotelSupplement=0;
      state.roomPlan='';
    }
    // Los vuelos solo se incorporan como cotización no cobrada; nunca como tarifa aérea confirmada.
    const validFlight = state.flightQuote && state.date &&
      state.flightQuote.adults === state.adults &&
      state.flightQuote.children === state.children &&
      state.flightQuote.arrival === state.date;
    if (!validFlight) state.flightQuote = null;
    state.total = round2(state.adults * state.adultUnit + state.children * state.childUnit +
      (validFlight ? Number(state.flightQuote.displayedPrice || 0) : 0) +
      (state.customHotel ? Number(state.hotelSupplement||0) : 0));
    // No descontar vuelos, hoteles alternativos ni otros extras.
    const standard=PRODUCT.tiers.length?
      Number(PRODUCT.tiers[0]?.occupancyPrices?.double??PRODUCT.tiers[0]?.pricePerPerson??PRODUCT.price):state.adultUnit;
    const eligibleBase=round2(
      Math.min(state.adultUnit,standard)*state.adults+
      Math.min(state.childUnit,round2(standard*PRODUCT.childFactor))*state.children);
    state.discountAmount=state.couponCode&&state.couponPercent>0?
      round2(eligibleBase*state.couponPercent/100):0;
    state.total=round2(state.total-state.discountAmount);
    const charge = calculateCharge(state.total);
    state.due = charge.due;
    state.mode = charge.mode;
    updateLiveQuote();
    updateHotelPreview();
  }

  function updateLiveQuote() {
    const totalPax = $('#bkTravelerTotal');
    if (totalPax) totalPax.textContent = String(state.travelers);
    const live = $('#bkLivePrice');
    if (live) live.textContent = PRODUCT.quoteOnly && state.total <= 0 ? 'Cotización pendiente' : money(state.total);
    const unit = $('#bkLiveUnit');
    if (unit) unit.textContent = PRODUCT.quoteOnly && state.total <= 0 ? 'Tarifa por confirmar' : (state.children ? `${money(state.adultUnit)} / ${money(state.childUnit)}` : money(state.adultUnit));
  }


  function updateHotelPreview() {
    const preview = $('#bkHotelPreview');
    if (!preview) return;
    const tier = getTier();
    if (!tier) { preview.hidden = true; return; }

    const english = languageIsEnglish();
    const image = $('#bkHotelImage');
    const placeholder = $('#bkHotelPlaceholder');
    const placeholderText = $('#bkHotelPlaceholderText');
    const badge = $('#bkHotelBadge');
    const name = $('#bkHotelName');
    const caption = $('#bkHotelCaption');
    const hotels = tierHotels(tier, english);
    const noAccommodation = Boolean(tier.noAccommodation || tier.code === 'sin-hotel');
    const selectedName = state.customHotel || (noAccommodation
      ? (english ? 'Tour only, no accommodation' : 'Solo tour, sin alojamiento')
      : (hotels.join(' / ') || (english ? (tier.nameEn || tier.name) : tier.name)));

    preview.hidden = false;
    badge.textContent = hotelStarsText(english ? (tier.starsEn || tier.stars || 'Hotel') : (tier.stars || 'Hotel'), english);
    name.textContent = selectedName;
    caption.textContent = state.customHotel ?
      (english ? 'Alternative hotel selected. Additional '+money(state.hotelSupplement)+'.' :
        'Hotel alternativo seleccionado · adicional '+money(state.hotelSupplement)) :
      noAccommodation ? (english ? 'This option does not include a hotel night.' : 'Esta opción no incluye noche de hotel.') :
      (english ? 'Photo of the planned accommodation.' : 'Imagen del hotel previsto.');

    const imagePath = state.customHotel ? '' : (tier.image || '');
    const showPlaceholder = (text) => {
      image.hidden = true;
      image.removeAttribute('src');
      placeholder.hidden = false;
      placeholderText.textContent = text;
    };

    if (!imagePath) {
      showPlaceholder(noAccommodation
        ? (english ? 'Tour without accommodation' : 'Tour sin alojamiento')
        : (english ? 'Hotel photo pending' : 'Foto del hotel pendiente'));
      return;
    }

    placeholder.hidden = true;
    image.hidden = false;
    image.alt = english ? (tier.imageAltEn || tier.imageAlt || selectedName) : (tier.imageAlt || selectedName);
    image.onload = () => { image.hidden = false; placeholder.hidden = true; };
    image.onerror = () => showPlaceholder(english ? 'Hotel photo pending' : 'Foto del hotel pendiente');
    image.src = assetURL(imagePath);
  }

  function buildModal() {
    const departure = PRODUCT.departures.length ? `
      <div class="form-field">
        <label for="bkDeparture">Horario de salida</label>
        <select id="bkDeparture" required>
          <option value="">Selecciona un horario</option>
          ${PRODUCT.departures.map((time) => `<option value="${escapeHTML(time)}" ${time === state.departureTime ? 'selected' : ''}>${escapeHTML(time)}</option>`).join('')}
        </select>
        <span class="form-error">Selecciona una hora de salida.</span>
      </div>` : '';

    const tierFields = PRODUCT.tiers.length ? `
      <div class="booking-subsection booking-subsection--hotel">
        <h3 data-en="Hotel option and accommodation">Opción de hotel y acomodación</h3>
        <div class="booking-form-grid booking-form-grid--2">
          <div class="form-field">
            <label for="bkTier" data-en="Hotel option">Opción de hotel</label>
            <select id="bkTier" required>${PRODUCT.tiers.map((tier) => `<option value="${escapeHTML(tier.code)}" data-en="${escapeHTML(tierOptionLabel(tier, true))}">${escapeHTML(tierOptionLabel(tier, false))}</option>`).join('')}</select>
          </div>
          <div class="form-field">
            <label for="bkOccupancy">Acomodación</label>
            <select id="bkOccupancy" required>
              <option value="single">Habitación simple</option>
              <option value="double" selected>Habitación doble</option>
              <option value="matrimonial">Habitación matrimonial</option>
              <option value="triple">Habitación triple</option>
              <option value="family">Habitación familiar</option>
            </select>
          </div>
        </div>
        <figure class="booking-hotel-preview" id="bkHotelPreview">
          <div class="booking-hotel-preview__media">
            <img id="bkHotelImage" alt="" loading="lazy" decoding="async" hidden>
            <div class="booking-hotel-preview__placeholder" id="bkHotelPlaceholder">
              <i class="fa-solid fa-hotel" aria-hidden="true"></i>
              <span id="bkHotelPlaceholderText">Foto del hotel pendiente</span>
            </div>
          </div>
          <figcaption class="booking-hotel-preview__content">
            <span class="booking-hotel-preview__badge" id="bkHotelBadge">Hotel</span>
            <strong id="bkHotelName">—</strong>
            <small id="bkHotelCaption"></small>
          </figcaption>
        </figure>
        <div class="booking-live-quote"><span>Precio por adulto / niño</span><strong id="bkLiveUnit">—</strong><span>Total referencial</span><strong id="bkLivePrice">—</strong></div>
        <p class="form-note">El total se actualiza al cambiar la categoría y la acomodación.</p>
      </div>` : '';

    const modal = document.createElement('div');
    modal.className = 'booking-modal';
    modal.id = 'bookingModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'bookingTitle');
    modal.innerHTML = `
      <div class="booking-box">
        <div class="booking-head">
          <div class="booking-head__copy">
            <span class="booking-head__eyebrow">Reserva tu experiencia</span>
            <h2 id="bookingTitle">${escapeHTML(PRODUCT.title)}</h2>
            <p><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHTML(PRODUCT.country)} <span aria-hidden="true">·</span> <i class="fa-regular fa-clock" aria-hidden="true"></i> ${escapeHTML(PRODUCT.duration)}</p>
          </div>
          <button type="button" class="close-modal" data-close-booking aria-label="Cerrar reserva">&times;</button>
        </div>
        <ol class="booking-steps">
          <li data-step-label="1" aria-current="step"><span>1</span><b>Datos de pasajeros</b></li>
          <li data-step-label="3"><span>2</span><b>Pago</b></li>
        </ol>
        <div class="booking-body">
          <div class="booking-error" id="bookingError" role="alert"></div>

          <section class="booking-step is-active" data-step="1">
            <div id="bkPackageSelection" class="booking-package-selection" hidden>
              <span>Tu viaje seleccionado</span>
              <strong id="bkPackageSelectionMain">—</strong>
              <small id="bkPackageSelectionDetail">—</small>
            </div>
            <div id="bkPaxList"></div>
            <div class="booking-form-grid booking-form-grid--2 booking-initial-fields">
              <div class="form-field booking-date-field" id="bkDateField">
                <label id="bkDateLabelText">Fecha del tour</label>
                <button type="button" class="booking-date-trigger" id="bkDateTrigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="bkCalendar">
                  <span id="bkDateDisplay">Selecciona una fecha</span>
                  <i class="fa-regular fa-calendar" aria-hidden="true"></i>
                </button>
                <input type="hidden" id="bkDate" value="">
                <div class="booking-calendar" id="bkCalendar" role="dialog" aria-label="Seleccionar fecha del tour" hidden>
                  <div class="booking-calendar__head">
                    <button type="button" class="booking-calendar__nav" id="bkCalPrev" aria-label="Mes anterior"><span aria-hidden="true">‹</span></button>
                    <strong id="bkCalMonth">—</strong>
                    <button type="button" class="booking-calendar__nav" id="bkCalNext" aria-label="Mes siguiente"><span aria-hidden="true">›</span></button>
                  </div>
                  <div class="booking-calendar__weekdays" aria-hidden="true"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
                  <div class="booking-calendar__grid" id="bkCalGrid"></div>
                </div>
                <small>Con al menos <span id="bkLeadDays"></span> días de anticipación.</small>
                <span class="form-error">Elige una fecha válida.</span>
              </div>
              ${departure || '<div class="form-field booking-field-placeholder" aria-hidden="true"></div>'}
            </div>
            <div class="booking-subsection booking-initial-travelers">
              <h3>Viajeros</h3>
              <div class="booking-form-grid booking-form-grid--3 travelers-grid">
                <div class="form-field"><label for="bkAdults">Adultos</label><div class="booking-counter" role="group" aria-label="Número de adultos"><button type="button" data-counter="bkAdults" data-change="-1" aria-label="Quitar un adulto">−</button><input type="number" id="bkAdults" min="1" max="12" value="${state.adults}" readonly aria-label="Adultos"><button type="button" data-counter="bkAdults" data-change="1" aria-label="Añadir un adulto">+</button></div></div>
                <div class="form-field"><label for="bkChildren">Niños</label><div class="booking-counter" role="group" aria-label="Número de niños"><button type="button" data-counter="bkChildren" data-change="-1" aria-label="Quitar un niño">−</button><input type="number" id="bkChildren" min="0" max="8" value="${state.children}" readonly aria-label="Niños"><button type="button" data-counter="bkChildren" data-change="1" aria-label="Añadir un niño">+</button></div><small>${PRODUCT.childMinAge ? `${PRODUCT.childMinAge} a 11 años · menores, coordinar por WhatsApp` : '0 a 11 años'}</small></div>
                <div class="traveler-total"><span>Total de viajeros</span><strong id="bkTravelerTotal">${state.travelers}</strong></div>
              </div>
            </div>
            ${tierFields}
            <div class="booking-subsection booking-notes-section">
              <div class="form-field"><label for="bkNotes">Comentarios o solicitudes (opcional)</label><textarea id="bkNotes" rows="2" maxlength="1200"></textarea></div>
            </div>
          </section>

                    <section class="booking-step" data-step="3">
            <div class="booking-summary">
              <div class="fact-row"><span>Experiencia</span><strong>${escapeHTML(PRODUCT.title)}</strong></div>
              <div class="fact-row"><span>Fecha</span><strong id="bkSumDate">—</strong></div>
              <div class="fact-row" ${PRODUCT.departures.length ? '' : 'hidden'}><span>Horario de salida</span><strong id="bkSumDeparture">—</strong></div>
              <div class="fact-row"><span>Adultos</span><strong id="bkSumAdults">—</strong></div>
              <div class="fact-row"><span>Niños</span><strong id="bkSumChildren">—</strong></div>
              <div class="fact-row"><span>Total de viajeros</span><strong id="bkSumPax">—</strong></div>
              <div class="fact-row"><span>Correo de contacto</span><strong id="bkSumEmail">—</strong></div>
              <div class="fact-row"><span>WhatsApp</span><strong id="bkSumPhone">—</strong></div>
              <div class="fact-row" id="bkSumPickupRow" hidden><span>Dirección propuesta de recojo (por validar)</span><strong id="bkSumPickup">—</strong></div>
              <div class="fact-row" ${PRODUCT.tiers.length ? '' : 'hidden'}><span data-en="Hotel option">Opción de hotel</span><strong id="bkSumTier">—</strong></div>
              <div class="fact-row" ${PRODUCT.tiers.length ? '' : 'hidden'}><span>Acomodación</span><strong id="bkSumOccupancy">—</strong></div>
              <div class="fact-row"><span>Tarifa adulto</span><strong id="bkSumAdultUnit">—</strong></div>
              <div class="fact-row" id="bkChildPriceRow"><span>Tarifa niño</span><strong id="bkSumChildUnit">—</strong></div>
              <p id="bkExtraTravelSummary" class="form-note" hidden></p>
              <div class="form-field" style="margin:12px 0">
                <label for="bkCouponCode">¿Tienes un cupón promocional?</label>
                <div style="display:flex;gap:8px">
                  <input type="text" id="bkCouponCode" maxlength="32" autocomplete="off" placeholder="Tu código" style="flex:1;min-width:0">
                  <button type="button" class="btn-outline" id="bkCouponApply">Aplicar</button>
                </div>
                <small id="bkCouponNotice" role="status" aria-live="polite"></small>
              </div>
              <div id="bkCouponPromoStatus" class="lx-bf-status" hidden></div>
              <div class="fact-row" id="bkCouponSavingRow" hidden><span>Descuento promocional</span><strong id="bkCouponSaving">—</strong></div>
              <div class="booking-total"><span>Total del viaje</span><strong id="bkSumTotal">—</strong></div>
            </div>
            <div class="booking-pay">
              <h3>¿Cómo deseas pagar?</h3>
              <div class="booking-payment-options" role="radiogroup" aria-label="Forma de pago">
                <label><input type="radio" name="bkPaymentMethod" value="pay_on_tour" checked><span><strong>${PRODUCT.kind === 'package' ? 'Solicitar reserva y coordinar el pago' : 'Pagar en efectivo al iniciar el tour'}</strong><small>${PRODUCT.kind === 'package' ? 'Sin cobro ahora: confirmaremos tus servicios y condiciones' : 'Pago pendiente hasta el inicio de la experiencia'}</small></span></label>
                <label><input type="radio" name="bkPaymentMethod" value="online" ${onlineConfigured() ? '' : 'disabled'}><span><strong>Pagar online ahora</strong><small id="bkOnlineAvailability">${onlineConfigured() ? 'Paga de forma segura con PayPal' : 'La pasarela no está habilitada para este producto'}</small></span></label>
              </div>
              <div id="bkPayOnTour"><p class="form-note">Tu registro se enviará a nuestro equipo. La reserva no estará pagada y la disponibilidad debe ser confirmada.</p><button type="button" class="btn-primary" id="bkSubmitCash">Enviar solicitud de reserva</button></div>
              <div id="bkPayOnline" hidden>
              <div class="booking-pay__amount"><span id="bkPayLabel">Pagas ahora</span><strong id="bkPayAmount">—</strong></div>
              <p class="booking-pay__note" id="bkPayNote"></p>
              <div id="paypalButtons"></div>
              <div class="booking-fallback" id="bkFallback" hidden>No hemos podido cargar la pasarela de pago. <a href="https://wa.me/51906472060" target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a>.</div>
              </div>
            </div>
          </section>

          <section class="booking-step booking-success" data-step="4" role="status" aria-live="polite">
            <div class="booking-success__mark" aria-hidden="true"><img class="booking-success__brand-mark" src="${escapeHTML(assetURL('assets/img/isotipo-latam-expeditions.png'))}" alt="" loading="eager"></div>
            <span class="booking-success__eyebrow">LATAM EXPEDITIONS · RESERVAS</span>
            <h2 id="bkSuccessTitle">¡Tus datos se enviaron correctamente!</h2>
            <p id="bkSuccessText"></p>
            <div class="booking-success__reference"><small>Número de solicitud</small><strong id="bkCode">—</strong></div>
            <p id="bkSuccessMethod"></p>
            <p id="bkDoneBalance"></p>
            <p class="booking-success__email" id="bkDoneEmail"></p>
            <p id="bkDoneAccount"></p>
            <button type="button" class="btn-outline" id="bkCheckReceipt" hidden>Comprobar recepción</button>
            <button type="button" class="btn-primary" data-close-booking>Entendido, cerrar</button>
          </section>
        </div>
        <div class="booking-actions" id="bkActions"><button type="button" class="btn-outline" id="bkBack" hidden>Volver</button><button type="button" class="btn-primary" id="bkNext">Continuar</button></div>
      </div>`;
    document.body.appendChild(modal);
    window.LatamI18n?.invalidate?.();
    applyI18n(modal);
    return modal;
  }

  function showError(message) {
    const box = $('#bookingError');
    box.textContent = T(message);
    box.classList.add('is-visible');
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function clearError() { $('#bookingError')?.classList.remove('is-visible'); }

  function fieldValid(input) {
    const field = input.closest('.form-field');
    const valid = input.checkValidity();
    field?.classList.toggle('has-error', !valid);
    input.setAttribute('aria-invalid', String(!valid));
    return valid;
  }

  function saveStep1() {
    const previousDate=state.date;
    state.date = $('#bkDate').value;
    if(previousDate&&previousDate!==state.date){state.couponCode='';state.couponPercent=0;state.couponExpiresAt='';}
    state.departureTime = $('#bkDeparture')?.value || '';
    state.adults = Number($('#bkAdults').value);
    state.children = Number($('#bkChildren').value);
    state.tier = $('#bkTier')?.value || state.tier;
    state.occupancy = $('#bkOccupancy')?.value || 'double';
    const dialCode = $('#bkPhoneDial').value;
    const nationalNumber = $('#bkPhone').value.replace(/\D/g, '');
    const mainPassenger=state.passengers[0]||{};
    const tourLanguage=$('#bkTourLanguage').value;
    state.holder={
      name:mainPassenger.name||'',firstName:mainPassenger.firstName||'',lastName:mainPassenger.lastName||'',
      nationality:mainPassenger.nationality||'',docType:mainPassenger.docType||'',
      docNumber:mainPassenger.docNumber||'',birth:mainPassenger.birth||'',
      email:$('#bkEmail').value.trim(), phone:`${dialCode}${nationalNumber}`,
      phoneCountryCode:dialCode,phoneNational:nationalNumber,tourLanguage,
      notes:$('#bkNotes').value.trim()
    };
    state.holder.notes+=(state.holder.notes?'\n':'')+'Idioma solicitado: '+tourLanguage.toUpperCase();
    const deferredCount=state.passengers.filter(p=>p.pendingDetails).length;
    if(deferredCount)state.holder.notes+='\nDatos pendientes para '+deferredCount+' pasajero(s) adicional(es).';
    state.pickupAddress = pickupFromPage();
    state.pickupStatus = 'pending_validation';
    if(state.flightQuote){
      state.holder.notes += (state.holder.notes?'\n':'')+
        'Solicitud con vuelos: '+state.flightQuote.airline+' '+state.flightQuote.origin+'-'+
        state.flightQuote.destination+', ida '+state.flightQuote.departure+
        ', regreso '+state.flightQuote.returnDate+
        ', tarifa observada '+money(state.flightQuote.displayedPrice)+
        (state.flightQuote.baggage==='checked'?' (equipaje facturado por cotizar)':'')+
        '. Sujeto a confirmación antes del pago.';
    }
    if(state.customHotel)state.holder.notes+=(state.holder.notes?'\n':'')+
      'Hotel alternativo seleccionado: '+state.customHotel+'; suplemento '+
        (state.hotelQuotePending?'pendiente de cotización':money(state.hotelSupplement))+
      (state.hotelAlternative?' (estancia '+money(state.hotelAlternative.stayTotal)+
        ', '+state.hotelAlternative.nights+' noches, tarifa observada Google Hotels)':'')+
      '. Verificar disponibilidad antes de la confirmación.';
    if(state.roomPlan)state.holder.notes+=(state.holder.notes?'\n':'')+
      'Distribución de habitaciones: '+state.roomPlan+(state.hotelQuotePending?' (precio pendiente, no cobrar automáticamente).':'.');
    recalculate();
  }

  function validateStep1() {
    const inputs = ['#bkDeparture','#bkEmail','#bkPhoneDial','#bkPhone','#bkTourLanguage'].map((selector) => $(selector)).filter(Boolean);
    let valid = inputs.every(fieldValid);
    const dateValue = $('#bkDate')?.value || '';
    const minValue = $('#bkDate')?.dataset.min || '';
    const validDate = Boolean(parseISODate(dateValue)) && (!minValue || dateValue >= minValue);
    $('#bkDateField')?.classList.toggle('has-error', !validDate);
    $('#bkDateTrigger')?.setAttribute('aria-invalid', String(!validDate));
    valid = valid && validDate;
    const total = Number($('#bkAdults').value) + Number($('#bkChildren').value);
    if (!PRODUCT.quoteOnly && ['chile-atacama-5d4n','chile-patagonia-6d5n'].includes(PRODUCT.slug)) {
      const tier=PRODUCT.tiers.find(t=>t.code===($('#bkTier')?.value||state.tier));
      const occupancy=$('#bkOccupancy')?.value||state.occupancy;
      const rate=tier?.occupancyPrices?.[occupancy];
      if(Number($('#bkAdults').value)!==2||Number($('#bkChildren').value)!==0||
         !Number.isFinite(Number(rate))||Number(rate)<=0) {
        showError('Esta tarifa de Chile corresponde a dos adultos en habitación doble (o matrimonial si la categoría lo permite). Para otras ocupaciones, menores o grupos, solicita una cotización personalizada antes de reservar.');
        return false;
      }
    }
    if (!PRODUCT.quoteOnly && PRODUCT.slug==='desierto-atacama-premium-5d4n' &&
        (Number($('#bkChildren').value)>0 || Number($('#bkAdults').value)>2)) {
      showError('Atacama Premium tiene tarifa confirmada solo para 1 o 2 adultos. Para grupos o menores, solicita una cotización personalizada antes de continuar.');
      return false;
    }
    if (PRODUCT.childMinAge>=18 && Number($('#bkChildren').value)>0) {
      showError('Esta experiencia es solo para adultos. Solicita una cotización personalizada si viajas con menores.');
      return false;
    }
    if (total < 1 || total > CONFIG.maxTravelers) {
      showError(`La reserva admite entre 1 y ${CONFIG.maxTravelers} viajeros.`);
      return false;
    }
    if (!valid) showError('Revisa los campos marcados antes de continuar.');
    return valid;
  }

  const tourLanguages = () => {
    const configured=Array.isArray(PRODUCT.languages)&&PRODUCT.languages.length?PRODUCT.languages:null;
    const country=PRODUCT.country.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const codes=configured||['es','en',...(country.includes('brasil')?['pt']:[]),...(country.includes('italia')?['it']:[])];
    const labels={es:'Español',en:'Inglés',pt:'Portugués',it:'Italiano',fr:'Francés',de:'Alemán'};
    return [...new Set(codes.map(code=>String(code).toLowerCase()))].filter(code=>labels[code])
      .map(code=>'<option value="'+code+'">'+labels[code]+'</option>').join('');
  };


  // Controles visuales de marca. El select nativo conserva el valor y la validación.
  function buildCustomBookingSelects() {
    if(!document.getElementById('lxBookingSelectStyle')){
      const style=document.createElement('style');style.id='lxBookingSelectStyle';
      style.textContent=".lx-custom-select{position:relative;width:100%;min-width:0}.lx-custom-select>select{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important}.lx-select-trigger{display:flex;align-items:center;gap:8px;width:100%;min-height:46px;text-align:left;padding:10px;border:1px solid #cedbd3;border-radius:11px;background:#fff;color:#183c2b;font:inherit;cursor:pointer}.lx-select-trigger:focus-visible{outline:2px solid #07873e;outline-offset:2px}.lx-select-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lx-select-trigger::after{content:'⌄';font-size:18px;color:#07873e}.lx-select-options{position:absolute;z-index:10050;top:calc(100% + 5px);left:0;right:0;max-height:min(330px,45vh);overflow:auto;background:#fff;border:1px solid #c9dcd0;border-radius:12px;box-shadow:0 12px 35px #123c242e;padding:6px}.lx-select-options[hidden]{display:none!important}.lx-select-search{box-sizing:border-box;width:100%;padding:10px;border:1px solid #d2dfd5;border-radius:8px;margin-bottom:5px;font:inherit;position:sticky;top:0;background:#fff;z-index:1}.lx-select-item{display:flex;width:100%;align-items:center;gap:9px;border:0;background:transparent;padding:9px 10px;text-align:left;border-radius:7px;color:#173e2b;font:inherit;cursor:pointer}.lx-select-item:hover,.lx-select-item:focus-visible,.lx-select-item[aria-selected=true]{background:#eaf5ee}.lx-select-flag{width:23px;height:16px;object-fit:cover;border:1px solid #e0e0e0;border-radius:2px;flex:none}.booking-phone-combined .lx-custom-select{flex:0 0 112px;width:112px;min-width:100px}.booking-phone-combined .lx-select-trigger{padding:10px 6px;gap:5px}@media(max-width:520px){.lx-select-options{max-height:38vh}.booking-phone-combined .lx-custom-select{flex-basis:98px;width:98px}}";document.head.append(style);
    }
    const targets=$$('#bkPaxList select[data-pax-field="docType"],#bkPaxList select[data-pax-field="nationality"],#bkTourLanguage,#bkPhoneDial');
    const closeAll=()=>{
      $$('.lx-select-options').forEach(panel=>panel.hidden=true);
      $$('.lx-select-trigger').forEach(btn=>btn.setAttribute('aria-expanded','false'));
    };
    if(!document.documentElement.dataset.lxSelectListeners){
      document.documentElement.dataset.lxSelectListeners='1';
      document.addEventListener('pointerdown',event=>{
        if(!event.target.closest('.lx-custom-select'))closeAll();
      });
      document.addEventListener('keydown',event=>{if(event.key==='Escape')closeAll();});
    }
    targets.forEach(select=>{
      if(select.parentElement?.classList.contains('lx-custom-select'))return;
      const isDial=select.id==='bkPhoneDial';
      const items=[...select.options].map((option,index)=>{
        const phone=isDial?PHONE_COUNTRIES[index]:null;
        return {index,value:option.value,label:phone?phone[0]:option.textContent.trim(),
          dial:phone?phone[1]:'',iso:phone?phone[2]:'',disabled:option.disabled};
      });
      const wrap=document.createElement('div');wrap.className='lx-custom-select';
      select.parentNode.insertBefore(wrap,select);wrap.append(select);
      const button=document.createElement('button');button.type='button';
      button.className='lx-select-trigger';button.setAttribute('aria-haspopup','listbox');
      button.setAttribute('aria-expanded','false');
      button.setAttribute('aria-label',select.getAttribute('aria-label')||select.closest('.form-field')?.querySelector('label')?.textContent||'Elegir opción');
      const value=document.createElement('span');value.className='lx-select-value';
      button.append(value);wrap.append(button);
      const panel=document.createElement('div');panel.className='lx-select-options';
      panel.setAttribute('role','listbox');panel.hidden=true;wrap.append(panel);
      const search=document.createElement('input');search.type='search';
      search.className='lx-select-search';search.placeholder='Buscar…';
      if(items.length>8)panel.append(search);
      const optionsWrap=document.createElement('div');panel.append(optionsWrap);
      const flag=(iso)=>{
        const img=document.createElement('img');img.className='lx-select-flag';
        img.src='https://flagcdn.com/w40/'+iso.toLowerCase()+'.png';
        img.alt='';img.loading='lazy';return img;
      };
      const display=()=>{
        const item=items[select.selectedIndex]||items[0];
        value.replaceChildren();
        const summary=document.createElement('span');
        summary.textContent=isDial?(item?.dial||'Código'):item?.label||'Seleccionar';
        if(isDial&&item?.iso)value.append(flag(item.iso));
        value.append(summary);
      };
      const render=(query='')=>{
        optionsWrap.replaceChildren();
        const normalized=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        items.filter(item=>!item.disabled&&[item.label,item.dial,item.iso].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(normalized))
          .forEach(item=>{
            const option=document.createElement('button');option.type='button';
            option.className='lx-select-item';option.setAttribute('role','option');
            option.setAttribute('aria-selected',String(item.index===select.selectedIndex));
            if(isDial&&item.iso)option.append(flag(item.iso));
            const label=document.createElement('span');
            label.textContent=isDial?item.dial+' · '+item.label:item.label;
            option.append(label);
            option.addEventListener('click',()=>{
              select.selectedIndex=item.index;select.dispatchEvent(new Event('change',{bubbles:true}));
              display();closeAll();button.focus();
            });
            optionsWrap.append(option);
          });
      };
      button.addEventListener('click',()=>{
        const open=panel.hidden;closeAll();
        panel.hidden=!open;button.setAttribute('aria-expanded',String(open));
        if(open){search.value='';render();if(items.length>8)search.focus();}
      });
      search.addEventListener('input',()=>render(search.value));
      select.addEventListener('change',display);display();
    });
  }

  function buildPassengers() {
    const list = $('#bkPaxList');
    const previous=[...list.querySelectorAll('.passenger-card')].map(card=>({
      type:card.dataset.passengerType,
      fields:[...card.querySelectorAll('input,select,textarea')].filter(node=>node.id).map(node=>({
        id:node.id,value:node.value
      })),
      deferred:!!card.querySelector('[data-defer-passenger]:checked')
    }));
    const passengerTypes = [...Array(state.adults).fill('adult'), ...Array(state.children).fill('child')];
    const documentTypes = Array.isArray(CONFIG.documentTypes) && CONFIG.documentTypes.length
      ? CONFIG.documentTypes
      : ['Pasaporte', 'DNI / Cédula de identidad / ID', 'Carné de extranjería', 'Otro'];
    const defaultDocument = CONFIG.defaultDocumentType || 'Pasaporte';
    list.innerHTML = passengerTypes.map((type, index) => `
      <fieldset class="passenger-card" data-pax="${index}" data-passenger-type="${type}">
        <legend>${index === 0 ? 'Titular de la reserva' : `Pasajero ${index + 1}`} <small>· ${type === 'adult' ? 'Adulto' : 'Niño'}</small></legend>
        ${PRODUCT.kind==='experience' && index>0 ? `<label class="booking-defer"><input type="checkbox" data-defer-passenger> Completaré los datos de este pasajero después</label>` : ''}
        <div class="booking-passenger-fields" data-passenger-fields>
        <div class="booking-form-grid booking-form-grid--2">
          <div class="form-field"><label for="paxName${index}">Nombres</label><input id="paxName${index}" data-pax-field="firstName" autocomplete="${index===0?'given-name':'off'}" minlength="2" required><span class="form-error">Completa los nombres.</span></div>
          <div class="form-field"><label for="paxLast${index}">Apellidos</label><input id="paxLast${index}" data-pax-field="lastName" autocomplete="${index===0?'family-name':'off'}" minlength="2" required><span class="form-error">Completa los apellidos.</span></div>
          <div class="form-field"><label for="paxDocType${index}">Tipo de documento</label><select id="paxDocType${index}" data-pax-field="docType" required>${documentTypes.map((typeName) => `<option value="${escapeHTML(typeName)}" ${typeName === defaultDocument ? 'selected' : ''}>${escapeHTML(typeName)}</option>`).join('')}</select></div>
          <div class="form-field"><label for="paxDoc${index}">Número de documento</label><input id="paxDoc${index}" data-pax-field="docNumber" required maxlength="50"><span class="form-error">Completa el documento.</span></div>
          <div class="form-field"><label for="paxNationality${index}">Nacionalidad</label><select id="paxNationality${index}" data-pax-field="nationality" required>${nationalityOptions()}</select><span class="form-error">Selecciona una nacionalidad.</span></div>
          <div class="form-field passenger-birth-field" data-birth-calendar><label for="paxBirth${index}">Fecha de nacimiento</label>
            <button type="button" class="booking-date-trigger" data-birth-trigger aria-haspopup="dialog" aria-expanded="false" aria-label="Elegir fecha de nacimiento"><span data-birth-display>Selecciona la fecha de nacimiento</span><i class="fa-regular fa-calendar" aria-hidden="true"></i></button>
            <input type="date" class="booking-birth-native" id="paxBirth${index}" data-pax-field="birth" required min="1900-01-01" max="${isoDate(new Date())}" tabindex="-1" aria-label="Fecha de nacimiento seleccionada">
            <div class="booking-calendar booking-birth-calendar" role="dialog" aria-label="Seleccionar fecha de nacimiento" hidden>
              <div class="booking-calendar__head"><button type="button" class="booking-calendar__nav" data-birth-prev aria-label="Mes anterior"><span aria-hidden="true">‹</span></button><strong data-birth-month>—</strong><button type="button" class="booking-calendar__nav" data-birth-next aria-label="Mes siguiente"><span aria-hidden="true">›</span></button></div>
              <div class="booking-birth-jump"><select data-birth-month-select aria-label="Mes de nacimiento"></select><select data-birth-year-select aria-label="Año de nacimiento"></select></div>
              <div class="booking-calendar__weekdays" aria-hidden="true"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
              <div class="booking-calendar__grid" data-birth-grid></div>
            </div>
            <span class="passenger-age" id="paxAge${index}" aria-live="polite" hidden></span><span class="form-error">Completa una fecha válida.</span>
          </div>
        </div>
        </div>
        ${index===0 ? `
          <section class="booking-passenger-contact" aria-label="Datos de contacto del titular">
            <h4>Contacto e idioma del tour</h4>
            <div class="booking-form-grid booking-form-grid--2">
              <div class="form-field"><label for="bkEmail">Correo electrónico</label><input type="email" id="bkEmail" autocomplete="email" required><span class="form-error">Introduce un correo válido.</span></div>
              <div class="form-field booking-phone-field"><label for="bkPhone">WhatsApp</label><div class="booking-phone-combined"><label class="visually-hidden" for="bkPhoneDial">Código de país</label><select id="bkPhoneDial" required aria-label="Código de país">${phoneCodeOptions()}</select><input type="tel" id="bkPhone" inputmode="tel" autocomplete="tel-national" placeholder="Número de WhatsApp" pattern="[0-9 ()\\-]{6,25}" minlength="6" maxlength="25" required aria-label="Número de WhatsApp"></div><span class="form-error">Introduce un WhatsApp válido.</span></div>
              <div class="form-field"><label for="bkTourLanguage">Idioma deseado para el tour</label><select id="bkTourLanguage" required>${tourLanguages()}</select></div>
            </div>
          </section>`:''}
      </fieldset>`).join('');
    list.querySelectorAll('.passenger-card').forEach((card,index)=>{
      if(previous[index]?.type===card.dataset.passengerType){
        previous[index].fields.forEach(({id,value})=>{const node=document.getElementById(id);if(node)node.value=value;});
      }
      const deferred=card.querySelector('[data-defer-passenger]');
      if(deferred){
        deferred.checked=!!previous[index]?.deferred;
        const sync=()=>{
          card.querySelector('[data-passenger-fields]').hidden=deferred.checked;
          card.querySelectorAll('[data-pax-field]').forEach(node=>{node.disabled=deferred.checked;});
        };
        deferred.addEventListener('change',sync);sync();
      }
    });
    // La decoración visual es opcional: un error de un selector no debe impedir
    // la captura de datos ni dejar una ventana vacía.
    try { buildCustomBookingSelects(); }
    catch (err) {
      console.error('[booking] Selectores personalizados no disponibles; se usarán los nativos.',err);
      document.querySelectorAll('.lx-custom-select').forEach(wrapper=>{
        const native=wrapper.querySelector('select');
        if(native){native.removeAttribute('style');wrapper.replaceWith(native);}
      });
    }
    list.querySelectorAll('[data-pax-field="birth"]').forEach((input) => {
      try {setupPassengerBirthCalendar(input);}
      catch(err){
        console.error('[booking] Calendario de nacimiento no disponible; campo nativo habilitado.',err);
        input.classList.add('is-fallback');input.removeAttribute('tabindex');
        const wrapper=input.closest('.passenger-birth-field');
        if(wrapper){
          const button=wrapper.querySelector('[data-birth-trigger]');
          if(button)button.hidden=true;
          const panel=wrapper.querySelector('.booking-birth-calendar');
          if(panel)panel.hidden=true;
        }
      }
      const updateAge = () => {
        const age = ageOnTravelDate(input.value);
        const output = input.closest('.passenger-birth-field')?.querySelector('.passenger-age');
        if (output) {output.hidden=age===null;output.textContent=age===null?'':`${age} ${age === 1 ? 'año' : 'años'}`;}
      };
      input.addEventListener('input', updateAge);
      input.addEventListener('change', updateAge);
      $('#bkDate')?.addEventListener('change',updateAge);
      updateAge();
    });
    applyI18n(list);
    window.LatamI18n?.invalidate?.();
  }

  function validateStep2() {
    const inputs = $$('[data-pax-field]', $('#bkPaxList')).filter(input=>!input.disabled);
    const valid = inputs.every(fieldValid);
    if (!valid) showError('Completa los datos de todos los pasajeros.');
    return valid;
  }

  function saveStep2() {
    const cards=$$('.passenger-card', $('#bkPaxList'));
    if(cards.length!==state.adults+state.children)
      throw new Error('El número de formularios no coincide con los viajeros seleccionados.');
    state.passengers = cards.map((card) => {
      const pendingDetails=!!card.querySelector('[data-defer-passenger]:checked');
      const value=field=>pendingDetails?'':(card.querySelector('[data-pax-field="'+field+'"]')?.value.trim()||'');
      const firstName=value('firstName'),lastName=value('lastName');
      return {firstName,lastName,name:[firstName,lastName].filter(Boolean).join(' '),
        nationality:value('nationality'),docType:value('docType'),
        docNumber:value('docNumber'),birth:value('birth'),
        passengerType:card.dataset.passengerType,pendingDetails};
    });
  }

  function occupancyLabel(code) {
    const label = ({ single:'Habitación simple', double:'Habitación doble', matrimonial:'Habitación matrimonial', triple:'Habitación triple', family:'Habitación familiar' })[code] || code;
    return T(label);
  }

  function paintSummary() {
    const formattedDate = new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-US' : 'es-PE', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${state.date}T12:00:00Z`));
    $('#bkSumDate').textContent = formattedDate;
    if ($('#bkSumDeparture')) $('#bkSumDeparture').textContent = state.departureTime || '—';
    $('#bkSumAdults').textContent = String(state.adults);
    $('#bkSumChildren').textContent = String(state.children);
    $('#bkSumPax').textContent = String(state.travelers);
    $('#bkSumEmail').textContent = state.holder.email;
    $('#bkSumPhone').textContent = state.holder.phone;
    $('#bkSumPickupRow').hidden = !state.pickupAddress;
    $('#bkSumPickup').textContent = state.pickupAddress || '—';
    if (PRODUCT.tiers.length) {
      const tier = getTier();
      $('#bkSumTier').textContent = tierOptionLabel(tier);
      $('#bkSumOccupancy').textContent = state.roomPlan || occupancyLabel(state.occupancy);
    }
    $('#bkSumAdultUnit').textContent = money(state.adultUnit);
    $('#bkSumChildUnit').textContent = money(state.childUnit);
    $('#bkChildPriceRow').hidden = state.children === 0;
    const addonSummary = $('#bkExtraTravelSummary');
    if (addonSummary) {
      const details = [];
      if(state.couponCode&&state.couponPercent>0)details.push('Cupón promocional aplicado · '+state.couponPercent+' %');
      if (state.flightQuote) details.push('Vuelos ida y regreso · '+money(state.flightQuote.displayedPrice)+
        (state.flightQuote.baggage === 'checked' ? ' · maleta facturada por cotizar' : ''));
      if (state.customHotel) details.push('Hotel alternativo: '+state.customHotel+' · '+
        (state.hotelQuotePending?'suplemento por confirmar':'adicional '+money(state.hotelSupplement)));
      if (state.roomPlan) details.push('Acomodación: '+state.roomPlan+(state.hotelQuotePending?' · suplemento por confirmar':''));
      addonSummary.textContent = details.join('  |  ');
      addonSummary.hidden = !details.length;
    }
    $('#bkCouponSavingRow').hidden=!(state.discountAmount>0);
    $('#bkCouponSaving').textContent=state.discountAmount>0?'-'+money(state.discountAmount):'';
    $('#bkCouponCode').value=state.couponCode||'';
    if(state.couponCode&&state.couponPercent>0&&state.couponExpiresAt)
      window.LatamBfShowCoupon($('#bkCouponPromoStatus'),state.couponPercent,state.couponExpiresAt,()=>{
        state.couponCode='';state.couponPercent=0;state.couponExpiresAt='';recalculate();
        $('#bkCouponSavingRow').hidden=true;
        $('#bkSumTotal').textContent=money(state.total);
        $('#bkPayAmount').textContent=money(state.due);
        $('#bkCouponNotice').textContent='El cupón ha caducado.';
      });
    else window.LatamBfShowCoupon($('#bkCouponPromoStatus'),0,'');
    $('#bkSumTotal').textContent = PRODUCT.quoteOnly && state.total <= 0 ? 'Pendiente de cotización' : money(state.total);
    $('#bkPayAmount').textContent = money(state.due);
    const isEnglish = document.documentElement.lang === 'en';
    $('#bkPayLabel').textContent = state.mode === 'completo'
      ? (isEnglish ? 'Pay in full now' : 'Pago total ahora')
      : (isEnglish ? 'Book now' : 'Reserva ahora');
    $('#bkPayNote').textContent = isEnglish
      ? 'You pay 100% now. Flights and alternative hotels still require manual supplier confirmation. If a service cannot be fulfilled, we will offer an agreed alternative or a refund.'
      : 'Pagas el 100% ahora. Los vuelos y hoteles alternativos requieren confirmación manual con proveedores. Si algún servicio no puede prestarse, te ofreceremos una alternativa acordada o la devolución correspondiente.';
    if(state.hotelQuotePending)$('#bkPayNote').textContent='El hotel alternativo solicitado queda pendiente de cotizar y no forma parte de este cobro. El importe mostrado corresponde al paquete con el hotel originalmente incluido y a los demás servicios con precio. Podrás aceptar una cotización separada antes de cambiar de hotel.';
    else if(PRODUCT.slug==='desierto-atacama-premium-5d4n')$('#bkPayNote').textContent=
      'Pago seguro del total. Te enviaremos la confirmación de hotel, excursiones y horarios. Los servicios están sujetos a disponibilidad; si alguno no estuviera disponible, podrás elegir una alternativa o solicitar la devolución.';
  }

  function goToStep(next) {
    step = next;
    $$('.booking-step').forEach((section) => section.classList.toggle('is-active', Number(section.dataset.step) === next));
    $$('.booking-steps li').forEach((item) => {
      const number = Number(item.dataset.stepLabel);
      item.classList.toggle('is-done', number < next);
      if (number === next) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
    });
    $('#bkBack').hidden = next === 1 || next === 4;
    $('#bkNext').hidden = next >= 3;
    $('.booking-steps').hidden = next === 4;
    $('#bkActions').hidden = next === 4;
    $('.booking-body')?.scrollTo({ top: 0, behavior: 'smooth' });
    clearError();
  }

  function requestKey() {
    if (crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 64);
  }

  // Código de seguimiento calculado a partir del ID que se envía a Apps Script.
  // Existe antes de la confirmación y NO implica que el correo haya sido recibido.
  // Mantener el mismo algoritmo en backend/ReservasSoloCorreo.gs.
  function bookingCodeFromKey(key) {
    const id = String(key || '').replace(/[^A-Za-z0-9]/g, '');
    return id.length >= 16 ? `LE-${id.slice(0, 12).toUpperCase()}` : '';
  }

  function payload() {
    return {
      requestKey: state.requestKey,
      slug: PRODUCT.slug,
      kind: PRODUCT.kind,
      title: PRODUCT.title,
      date: state.date,
      departureTime: state.departureTime,
      travelers: state.travelers,
      adults: state.adults,
      children: state.children,
      tier: state.tier,
      occupancy: state.occupancy,
      holder: state.holder,
      pickupAddress: state.pickupAddress,
      pickupStatus: 'pending_validation',
      paymentMethod: state.paymentMethod,
      paymentStatus: state.paymentMethod === 'pay_on_tour' ? 'pending' : 'awaiting_payment',
      quoteOnly: PRODUCT.quoteOnly,
      passengers: state.passengers,
      tourLanguage:state.holder.tourLanguage||'es',
      couponCode:state.couponCode,
      quotedTotal: state.total,
      quotedDue: state.due,
      mode: state.mode,
      currency: CONFIG.currency,
      // Campos adicionales no constituyen emisión; el importe exige revisión del proveedor.
      includedHotel: PRODUCT.tiers.length?tierHotels(getTier(),false).join(' / '):'',
      roomPlan:state.roomPlan,
      hotelQuotePending:state.hotelQuotePending,
      pendingHotelRequest:state.hotelQuotePending?state.customHotel:'',
      flightSelection: state.flightQuote ? {
        origin: state.flightQuote.origin, destination: state.flightQuote.destination,
        departure: state.flightQuote.departure, returnDate: state.flightQuote.returnDate,
        airline: state.flightQuote.airline, outbound: state.flightQuote.outbound,
        inbound: state.flightQuote.inbound, observedPrice: state.flightQuote.observedPrice,
        displayedPrice: state.flightQuote.displayedPrice, baggage: state.flightQuote.baggage,
        quoteToken: String(state.flightQuote.quoteToken||'')
      } : null,
      alternateHotel: state.customHotel || '',
      alternateHotelSupplement: state.customHotel ? state.hotelSupplement : 0,
      alternateHotelDetails: state.customHotel&&state.hotelAlternative?{...state.hotelAlternative}:null,
      language: document.documentElement.lang || 'es'
    };
  }

  // Consulta de estado de pago, sin datos personales. Evita que un popup PayPal
  // permanezca indefinidamente esperando un postMessage de los iframes Google.
  function queryPayPalOrderStatus(requestKey,waitMs=4500){
    return new Promise(resolve=>{
      if(!/^[A-Za-z0-9_-]{24,80}$/.test(String(requestKey||''))){resolve(null);return;}
      const cb='__latamPayStatus_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,15);
      const script=document.createElement('script');let completed=false;
      const done=(result)=>{
        if(completed)return;completed=true;clearTimeout(timer);
        delete window[cb];script.remove();resolve(result||null);
      };
      window[cb]=(reply)=>done(reply);
      const timer=setTimeout(()=>done(null),waitMs);
      const params=new URLSearchParams({action:'paypal_order_status',requestKey,callback:cb,_:String(Date.now())});
      script.src=CONFIG.endpoint.split('?')[0]+'?'+params.toString();
      script.onerror=()=>done(null);
      document.head.append(script);
    });
  }

  function callBackendViaFrame(action,data) {
    return new Promise((resolve,reject)=>{
      const key=String(data?.requestKey||'');
      if(!/^[A-Za-z0-9]{16,80}$/.test(key)){
        reject(new Error('Falta un identificador válido para el pago. Vuelve al paso anterior.'));return;
      }
      const iframe=document.createElement('iframe');
      iframe.name='lx_pay_'+key.slice(0,20)+'_'+Math.random().toString(36).slice(2,8);
      iframe.hidden=true;iframe.setAttribute('aria-hidden','true');
      const form=document.createElement('form');form.hidden=true;
      form.method='POST';form.action=CONFIG.endpoint;form.target=iframe.name;
      for(const [name,value] of Object.entries({action,payload:JSON.stringify(data)})){
        const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.append(input);
      }
      let finished=false,timer,pollTimer;
      const finish=(error,result)=>{
        if(finished)return;finished=true;
        clearTimeout(timer);clearTimeout(pollTimer);window.removeEventListener('message',onMessage);
        form.remove();setTimeout(()=>iframe.remove(),500);
        if(error)reject(error);else resolve(result);
      };
      const onMessage=(event)=>{
        const reply=event.data;
        if(event.source!==iframe.contentWindow||!isGoogleScriptOrigin(event.origin)||
           !reply||reply.type!=='latam-paypal-response'||reply.action!==action||reply.requestKey!==key)return;
        if(reply.ok!==true){finish(new Error(reply.error||'El servidor no pudo procesar la operación.'));return;}
        if(action==='createOrder'&&!reply.orderId){
          finish(new Error('PayPal no devolvió una orden válida.'));return;
        }
        finish(null,reply);
      };
      window.addEventListener('message',onMessage);
      timer=setTimeout(()=>finish(new Error(action==='captureOrder'?
        'No se pudo verificar la captura. No pagues nuevamente; contacta al equipo con tu referencia.':
        'La creación de la orden tardó demasiado. Inténtalo nuevamente.')),90000);
      document.body.append(iframe,form);
      const poll=async ()=>{
        if(finished)return;
        try{
          const status=await queryPayPalOrderStatus(key);
          if(finished)return;
          if(status?.ok===true&&status.requestKey===key){
            if(action==='createOrder'&&status.orderId){
              finish(null,{ok:true,orderId:status.orderId});return;
            }
            if(action==='captureOrder'&&status.captured===true&&status.bookingCode){
              finish(null,{ok:true,bookingCode:status.bookingCode,balance:0});return;
            }
            if(action==='captureOrder'&&['PAGO_SIN_REGISTRO','REVISION'].includes(status.status)){
              finish(new Error('PayPal procesó el pago pero necesita revisión manual. No vuelvas a pagar. Orden: '+(status.orderId||'')));return;
            }
          }
        }catch(err){console.warn('[LATAM] Consulta de estado PayPal no disponible',err?.message||err)}
        if(!finished)pollTimer=setTimeout(poll,1600);
      };
      try{form.submit();pollTimer=setTimeout(poll,2200);}catch(error){finish(error);}
    });
  }

  async function callBackend(action, data) {
    if (!CONFIG.endpoint || CONFIG.endpoint.startsWith('PEGAR_AQUI')) throw new Error('El sistema de reservas aún no está conectado con Google Apps Script.');
    if((action==='createOrder'||action==='captureOrder')&&isGoogleScriptOrigin(new URL(CONFIG.endpoint).origin))
      return callBackendViaFrame(action,data);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 60000) : null;
    try {
      const response = await fetch(CONFIG.endpoint, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify({ action, data }), signal:controller?.signal });
      if (!response.ok) throw new Error(`El servidor respondió ${response.status}`);
      const json = await response.json();
      if (!json.ok) throw new Error(json.error || 'Error desconocido del servidor');
      return json;
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('La confirmación está tardando demasiado. No vuelvas a pagar; revisa tu correo o escríbenos.');
      throw error;
    } finally { if (timer) clearTimeout(timer); }
  }

  // Google Apps Script no admite lectura CORS desde GitHub Pages. Mantenemos el POST
  // por formulario oculto y verificamos EXCLUSIVAMENTE mediante acuse o consulta de estado.
  // Un timeout no significa que el correo haya fallado y NO debe iniciar otro POST.
  const isGoogleScriptOrigin = (origin) => {
    try {
      const url = new URL(origin);
      return url.protocol === 'https:' && (
        url.hostname === 'script.google.com' ||
        url.hostname === 'script.googleusercontent.com' ||
        url.hostname.endsWith('.script.googleusercontent.com') ||
        url.hostname.endsWith('-script.googleusercontent.com')
      );
    } catch (_) { return false; }
  };
  const isReceiptFor = (reply, requestKey) => Boolean(
    reply && reply.type === 'latam-booking-receipt' && reply.requestKey === requestKey
  );
  const confirmedReceipt = (reply) => {
    if (!reply || reply.pending) return null;
    if (reply.ok === true && reply.emailSent === true) return reply;
    throw new Error(reply.error || 'El servidor no pudo procesar la solicitud. Revisa tu correo antes de volver a intentar.');
  };

  // Consulta read-only vía JSONP. No contiene nombre, correo, documento ni dirección.
  // Se usa un callback único en cada intento para evitar interferencia entre peticiones.
  function queryReceiptStatus(requestKey, waitMs = 3200) {
    return new Promise((resolve) => {
      const callback = `__latamReceipt_${requestKey.slice(0, 12)}_${Math.random().toString(36).slice(2, 9)}`;
      const script = document.createElement('script');
      let done = false;
      let timeout;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        delete window[callback];
        script.remove();
        resolve(value || null);
      };
      window[callback] = finish;
      timeout = setTimeout(() => finish(null), waitMs);
      script.onerror = () => finish(null);
      const params = new URLSearchParams({ action:'status', requestKey, callback, _:String(Date.now()) });
      script.src = `${CONFIG.endpoint.split('?')[0]}?${params.toString()}`;
      document.head.appendChild(script);
    });
  }

  // Segundo canal: página HTML de estado que también emite un acuse con postMessage.
  // No crea reservas ni envía correos: es seguro volver a consultar.
  function queryReceiptFrame(requestKey, waitMs = 3300) {
    return new Promise((resolve) => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('aria-hidden','true');
      let done = false;
      let timeout;
      const finish = (reply) => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        window.removeEventListener('message', onMessage);
        setTimeout(() => frame.remove(), 250);
        resolve(reply || null);
      };
      const onMessage = (event) => {
        if (!isGoogleScriptOrigin(event.origin) || !isReceiptFor(event.data, requestKey)) return;
        if (!event.data.pending) finish(event.data);
      };
      window.addEventListener('message', onMessage);
      timeout = setTimeout(() => finish(null), waitMs);
      frame.src = `${CONFIG.endpoint.split('?')[0]}?${new URLSearchParams({ action:'status_html', requestKey, _:String(Date.now()) })}`;
      document.body.appendChild(frame);
    });
  }

  async function recheckEmailReceipt(requestKey) {
    const result = await queryReceiptStatus(requestKey);
    if (confirmedReceipt(result)) return result;
    const viaFrame = await queryReceiptFrame(requestKey);
    return confirmedReceipt(viaFrame);
  }

  async function submitEmailOnly(data) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(CONFIG.endpoint || '')) {
      throw new Error('Configura la URL /exec pública de Google Apps Script antes de recibir solicitudes.');
    }
    const iframe = document.createElement('iframe');
    const id = `latam_booking_${data.requestKey.slice(0,20)}`;
    iframe.name = id;
    iframe.hidden = true;
    iframe.setAttribute('aria-hidden','true');
    const form = document.createElement('form');
    form.hidden = true;
    form.method = 'POST';
    form.target = id;
    form.action = CONFIG.endpoint;
    const fields = { action: 'registerPayOnTour', payload: JSON.stringify(data) };
    for (const [name, value] of Object.entries(fields)) {
      const field = document.createElement('input');
      field.type = 'hidden'; field.name = name; field.value = value;
      form.appendChild(field);
    }
    document.body.append(iframe, form);
    let resolveDirect;
    let directReply = null;
    const direct = new Promise(resolve => { resolveDirect = resolve; });
    const onMessage = (event) => {
      if (!isGoogleScriptOrigin(event.origin) || !isReceiptFor(event.data, data.requestKey)) return;
      if (!event.data.pending) {
        directReply = event.data;
        resolveDirect(event.data);
      }
    };
    window.addEventListener('message', onMessage);
    let submitted = false;
    try {
      form.submit();
      submitted = true;
      // Se consulta durante unos segundos: correo y caché no se actualizan
      // simultáneamente. Se prueban canales alternativos sin reenviar el formulario.
      for (let attempt = 0; attempt < 7; attempt++) {
        const immediate = await Promise.race([
          direct,
          new Promise(resolve => setTimeout(() => resolve(null), 1000))
        ]);
        if (confirmedReceipt(immediate)) return immediate;
        const status = await Promise.race([direct, queryReceiptStatus(data.requestKey)]);
        if (confirmedReceipt(status)) return status;
        if (attempt === 1 || attempt === 4) {
          const frameStatus = await Promise.race([direct, queryReceiptFrame(data.requestKey)]);
          if (confirmedReceipt(frameStatus)) return frameStatus;
        }
      }
      if (confirmedReceipt(directReply)) return directReply;
      // No presentar "correo enviado correctamente" sin acuse: el POST puede
      // haberse entregado, pero la comprobación está bloqueada por el navegador.
      console.warn('[Latam Reservas] Google Apps Script no devolvió acuse de recepción. No reenviar el POST automáticamente.');
      return { unverified:true, requestKey:data.requestKey };
    } finally {
      window.removeEventListener('message', onMessage);
      // Conservar la navegación hasta que el servidor la procese.
      setTimeout(() => { iframe.remove(); form.remove(); }, submitted ? 6000 : 0);
    }
  }


  function showUnverifiedConfirmation() {
    $('.booking-success').classList.add('booking-success--unverified');
    $('#bkSuccessTitle').textContent = 'Solicitud enviada · Recepción por verificar';
    $('#bkSuccessText').textContent = 'Tu solicitud fue enviada desde esta página. La confirmación automática de recepción aún no está disponible. Conserva el número de solicitud y revisa si recibiste nuestra copia por correo. Para evitar duplicados, no completes otro envío mientras verificamos su recepción.';
    $('#bkCode').textContent = bookingCodeFromKey(state.requestKey) || '—';
    $('#bkSuccessMethod').textContent = 'Forma de pago: Pago en efectivo al iniciar el tour (pendiente).';
    $('#bkDoneBalance').textContent = `Pago pendiente: ${money(state.total)}.`;
    $('#bkDoneEmail').textContent = `Correo indicado: ${state.holder.email}. La copia al cliente tampoco puede verificarse desde esta pantalla.`;
    $('#bkDoneAccount').textContent = 'Pulsa «Comprobar recepción» para consultar el estado SIN volver a enviar los datos.';
    $('#bkCheckReceipt').hidden = false;
    state.confirmation = null;
    goToStep(4);
  }

  function loadPayPal() {
    if (window.paypal) return Promise.resolve(window.paypal);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(CONFIG.paypalClientId)}&currency=${encodeURIComponent(CONFIG.currency)}&intent=capture&components=buttons`;
      script.async = true;
      script.onload = () => resolve(window.paypal);
      script.onerror = () => reject(new Error('No se pudo cargar PayPal'));
      document.head.appendChild(script);
    });
  }

  async function mountPayment() {
    const container = $('#paypalButtons');
    container.innerHTML = `<div class="booking-loading">${T('Cargando pasarela de pago…')}</div>`;
    $('#bkFallback').hidden = true;
    if (!CONFIG.paypalClientId || CONFIG.paypalClientId.startsWith('PEGAR_AQUI') || !CONFIG.endpoint || CONFIG.endpoint.startsWith('PEGAR_AQUI')) {
      container.innerHTML = '';
      $('#bkFallback').hidden = false;
      showError('La pasarela todavía no está configurada. Completa el Client ID de PayPal y la URL de Google Apps Script.');
      return;
    }
    try {
      // Crear la orden ANTES de abrir la ventana de PayPal evita que el popup
      // se quede en about:blank esperando un POST lento de Apps Script.
      // La orden se crea sin capturar fondos; la captura ocurre tras aprobación.
      const prepared=await callBackend('createOrder',payload());
      if(!prepared?.orderId)throw new Error('No llegó el identificador de orden PayPal.');
      const paypal = await loadPayPal();
      container.innerHTML = '';
      if (paypalButtons?.close) { try { await paypalButtons.close(); } catch (_) {} }
      paypalButtons = paypal.Buttons({
        style: { layout:'vertical', shape:'rect', label:'pay', height:46 },
        createOrder: () => prepared.orderId,
        onApprove: async (data) => {
          if (paymentInProgress) return;
          paymentInProgress = true;
          $('#bkActions').hidden = true;
          container.innerHTML = `<div class="booking-loading">${T('Confirmando el pago…')}</div>`;
          try { showConfirmation(await callBackend('captureOrder', { orderId:data.orderID, requestKey:state.requestKey })); }
          catch (error) { showError(error.message || 'No pudimos confirmar el pago. No vuelvas a pagar.'); container.innerHTML=''; $('#bkFallback').hidden=false; }
          finally { paymentInProgress = false; }
        },
        onCancel: () => showError('Has cancelado el pago. No se ha realizado ningún cargo.'),
        onError: (error) => { console.error('[PayPal]', error); showError('No se pudo abrir PayPal. No se ha realizado ningún cargo.'); $('#bkFallback').hidden=false; }
      });
      if (paypalButtons.isEligible && !paypalButtons.isEligible()) throw new Error('PayPal no está disponible en este navegador');
      await paypalButtons.render('#paypalButtons');
    } catch (error) {
      console.error(error); container.innerHTML=''; $('#bkFallback').hidden=false; showError(error?.message||'No hemos podido preparar la orden de pago. Comprueba tu conexión y vuelve a intentar.');
    }
  }

  function showConfirmation(response) {
    $('.booking-success').classList.remove('booking-success--unverified');
    $('#bkCheckReceipt').hidden = true;
    $('#bkCode').textContent = response.bookingCode || bookingCodeFromKey(state.requestKey) || '—';
    $('#bkDoneEmail').textContent = state.paymentMethod === 'pay_on_tour' ? (response.emailSent ? `Enviamos una copia a ${state.holder.email}.` : `Recibimos tu solicitud, pero no pudimos enviar la copia automática a ${state.holder.email}. Nuestro equipo se pondrá en contacto.`) : state.holder.email;
    const cash = state.paymentMethod === 'pay_on_tour';
    $('#bkSuccessTitle').textContent = cash ? 'Solicitud recibida · pendiente de confirmación' : 'Pago recibido · emisión pendiente';
    $('#bkSuccessText').textContent = cash ?
      'Recibimos tu solicitud para '+PRODUCT.title+'. Verificaremos vuelos, alojamiento y servicios con los proveedores. Todavía no has pagado y esta solicitud no constituye una emisión ni una reserva confirmada.' :
      'Recibimos tu pago. Nuestro equipo gestionará la confirmación de los servicios y, cuando corresponda, la emisión manual.';
    $('#bkSuccessMethod').textContent = cash ? (PRODUCT.kind==='package'?'No se ha realizado ningún cobro. Coordinaremos disponibilidad y pago.':'Forma de pago: efectivo al iniciar el tour (pendiente).') : ''; 
    const balance = Number(response.balance || 0);
    const isEnglish = document.documentElement.lang === 'en';
    $('#bkDoneBalance').textContent = cash ? (state.hotelQuotePending?'Suplemento del hotel por confirmar; el importe final será comunicado por nuestro equipo.':
      `Importe mostrado: ${money(state.total)} (sujeto a confirmación de proveedores).`) : balance > 0
      ? `${isEnglish ? 'Outstanding balance' : 'Saldo pendiente'}: ${money(balance)}.`
      : (isEnglish ? 'The booking has been paid in full.' : 'La reserva quedó pagada por completo.');
    let user = null;
    try { user = JSON.parse(localStorage.getItem('latamExpeditionsUser') || 'null'); } catch (_) {}
    $('#bkDoneAccount').innerHTML = cash ? '' : user && String(user.email || '').toLowerCase() === state.holder.email.toLowerCase()
      ? `<a href="${BASE}mis-viajes.html">${isEnglish ? 'View this booking in My trips' : 'Ver esta reserva en Mis viajes'}</a>`
      : (isEnglish
        ? `Create an account with <strong>${escapeHTML(state.holder.email)}</strong> to view this booking in <a href="${BASE}registro.html">My trips</a>.`
        : `Puedes crear una cuenta con <strong>${escapeHTML(state.holder.email)}</strong> para consultar esta reserva en <a href="${BASE}registro.html">Mis viajes</a>.`);
    applyI18n($('#bkDoneAccount'));
    state.confirmation = response;
    window.LatamI18n?.invalidate?.();
    goToStep(4);
  }

  function prefillAccount() {
    let user = null;
    try { user = JSON.parse(localStorage.getItem('latamExpeditionsUser') || 'null'); } catch (_) {}
    if (!user) return;
    if (!$('#bkEmail').value && user.email) $('#bkEmail').value = user.email;
    if (!$('#bkPhone').value && user.phone) {
      const stored = String(user.phone).trim();
      const digits = stored.replace(/\D/g, '');
      const codes = [...new Set(PHONE_COUNTRIES.map(([, dial]) => dial))].sort((a,b) => b.length - a.length);
      const match = stored.startsWith('+') ? codes.find((dial) => digits.startsWith(dial.slice(1))) : null;
      if (match) {
        $('#bkPhoneDial').value = match;
        $('#bkPhone').value = digits.slice(match.length - 1);
      } else $('#bkPhone').value = digits;
    }
  }

  function setupPassengerBirthCalendar(input) {
    const field = input.closest('[data-birth-calendar]');
    const trigger = field.querySelector('[data-birth-trigger]');
    const calendar = field.querySelector('.booking-birth-calendar');
    const grid = field.querySelector('[data-birth-grid]');
    const display = field.querySelector('[data-birth-display]');
    if(input.value&&display)display.textContent=formatBookingDate(input.value);
    const monthTitle = field.querySelector('[data-birth-month]');
    const monthSelect = field.querySelector('[data-birth-month-select]');
    const yearSelect = field.querySelector('[data-birth-year-select]');
    const prev = field.querySelector('[data-birth-prev]');
    const next = field.querySelector('[data-birth-next]');
    const today = new Date(); today.setHours(12,0,0,0);
    // Año y mes desplegables: no es necesario retroceder decenas de años clic a clic.
    const monthFormatter = new Intl.DateTimeFormat(bookingLocale(), { month:'long' });
    monthSelect.innerHTML = Array.from({length:12}, (_,i) => `<option value="${i}">${monthFormatter.format(new Date(2020,i,1))}</option>`).join('');
    yearSelect.innerHTML = Array.from({length:today.getFullYear()-1899}, (_,i) => `<option value="${today.getFullYear()-i}">${today.getFullYear()-i}</option>`).join('');
    let view = new Date(today.getFullYear()-25, today.getMonth(), 1);
    const hide = () => { calendar.hidden=true; trigger.setAttribute('aria-expanded', 'false'); };
    const render = () => {
      const monthText = new Intl.DateTimeFormat(bookingLocale(), {month:'long',year:'numeric'}).format(view);
      monthTitle.textContent = monthText.charAt(0).toUpperCase()+monthText.slice(1);
      monthSelect.value = String(view.getMonth()); yearSelect.value = String(view.getFullYear());
      const first = new Date(view.getFullYear(),view.getMonth(),1);
      const mondayOffset=(first.getDay()+6)%7;
      const start=new Date(first);start.setDate(1-mondayOffset);
      grid.innerHTML = Array.from({length:42},(_,i)=>{
        const day=new Date(start);day.setDate(start.getDate()+i);
        const value=isoDate(day);const outside=day.getMonth()!==view.getMonth();
        const disabled=day>today || day.getFullYear()<1900;
        return `<button type="button" data-birth-date="${value}" class="booking-calendar__day${outside ? ' is-outside' : ''}${value===input.value ? ' is-selected' : ''}" ${disabled ? 'disabled' : ''} aria-label="${escapeHTML(formatBookingDate(value))}">${day.getDate()}</button>`;
      }).join('');
      prev.disabled=view.getFullYear()===1900 && view.getMonth()===0;
      next.disabled=view.getFullYear()===today.getFullYear() && view.getMonth()===today.getMonth();
    };
    trigger.addEventListener('click', () => {
      if (!calendar.hidden) {hide();return;}
      document.querySelectorAll('.booking-calendar:not([hidden])').forEach((node) => {node.hidden=true;node.closest('.form-field')?.querySelector('[aria-expanded]')?.setAttribute('aria-expanded','false');});
      const selected=parseISODate(input.value);
      if(selected)view=new Date(selected.getFullYear(),selected.getMonth(),1);
      render();calendar.hidden=false;trigger.setAttribute('aria-expanded','true');
    });
    prev.addEventListener('click',()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);render();});
    next.addEventListener('click',()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);render();});
    const jump=()=>{view=new Date(Number(yearSelect.value),Number(monthSelect.value),1);render();};
    monthSelect.addEventListener('change',jump);yearSelect.addEventListener('change',jump);
    grid.addEventListener('click',(event)=>{
      const button=event.target.closest('[data-birth-date]');
      if(!button || button.disabled)return;
      input.value=button.dataset.birthDate;
      display.textContent=formatBookingDate(input.value);
      field.classList.remove('has-error');
      hide();input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
    });
    document.addEventListener('click', function closeOutside(event) {
      if (!field.isConnected) {document.removeEventListener('click',closeOutside);return;}
      if (!calendar.hidden && !field.contains(event.target))hide();
    });
    field.addEventListener('keydown',(event)=>{if(event.key==='Escape' && !calendar.hidden){hide();trigger.focus();}});
  }

  function setupBookingCalendar(minDate) {
    const input = $('#bkDate');
    const field = $('#bkDateField');
    const triggerButton = $('#bkDateTrigger');
    const display = $('#bkDateDisplay');
    const calendar = $('#bkCalendar');
    const monthLabel = $('#bkCalMonth');
    const grid = $('#bkCalGrid');
    const previousButton = $('#bkCalPrev');
    const nextButton = $('#bkCalNext');
    if (!input || !triggerButton || !calendar || !grid) return;

    input.dataset.min = isoDate(minDate);
    let viewDate = new Date(minDate.getFullYear(), minDate.getMonth(), 1);

    const closeCalendar = () => {
      calendar.hidden = true;
      triggerButton.setAttribute('aria-expanded', 'false');
    };
    const openCalendar = () => {
      const selected = parseISODate(input.value);
      if (selected) viewDate = new Date(selected.getFullYear(), selected.getMonth(), 1);
      renderCalendar();
      calendar.hidden = false;
      triggerButton.setAttribute('aria-expanded', 'true');
    };
    const renderCalendar = () => {
      const monthText = new Intl.DateTimeFormat(bookingLocale(), { month: 'long', year: 'numeric' }).format(viewDate);
      monthLabel.textContent = monthText.charAt(0).toUpperCase() + monthText.slice(1);
      const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
      const firstWeekdayMonday = (first.getDay() + 6) % 7;
      const gridStart = new Date(first);
      gridStart.setDate(first.getDate() - firstWeekdayMonday);
      const selected = input.value;
      const today = isoDate(new Date());
      const minValue = isoDate(minDate);
      grid.innerHTML = Array.from({ length: 42 }, (_, index) => {
        const day = new Date(gridStart);
        day.setDate(gridStart.getDate() + index);
        const value = isoDate(day);
        const outside = day.getMonth() !== viewDate.getMonth();
        const disabled = value < minValue;
        const selectedDay = value === selected;
        const isToday = value === today;
        return `<button type="button" class="booking-calendar__day${outside ? ' is-outside' : ''}${selectedDay ? ' is-selected' : ''}${isToday ? ' is-today' : ''}" data-date="${value}" ${disabled ? 'disabled' : ''} aria-label="${escapeHTML(formatBookingDate(value))}" ${selectedDay ? 'aria-current="date"' : ''}>${day.getDate()}</button>`;
      }).join('');
      const previousMonthEnd = new Date(viewDate.getFullYear(), viewDate.getMonth(), 0);
      previousButton.disabled = isoDate(previousMonthEnd) < minValue;
    };

    triggerButton.addEventListener('click', () => calendar.hidden ? openCalendar() : closeCalendar());
    previousButton.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar(); });
    nextButton.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar(); });
    grid.addEventListener('click', (event) => {
      const dayButton = event.target.closest('[data-date]');
      if (!dayButton || dayButton.disabled) return;
      input.value = dayButton.dataset.date;
      state.date = input.value;
      display.textContent = formatBookingDate(input.value, { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
      field?.classList.remove('has-error');
      triggerButton.setAttribute('aria-invalid', 'false');
      closeCalendar();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    document.addEventListener('click', (event) => {
      if (!calendar.hidden && !field?.contains(event.target)) closeCalendar();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !calendar.hidden) { closeCalendar(); triggerButton.focus(); }
    });
    renderCalendar();
  }

  async function init() {
    try {
      const response = await fetch(`${BASE}assets/data/catalog.json`, { cache:'no-store' });
      CONFIG = (await response.json()).booking;
    } catch (error) { console.error('[booking] No se pudo cargar la configuración', error); return; }

    state.adults = Number(CONFIG.defaultAdults || 2);
    state.children = Number(CONFIG.defaultChildren || 0);
    const modal = buildModal();
    const couponInput=$('#bkCouponCode'),couponNotice=$('#bkCouponNotice'),couponBtn=$('#bkCouponApply');
    couponBtn.addEventListener('click',async()=>{
      if(paymentInProgress)return;
      const code=String(couponInput.value||'').trim().toUpperCase();
      if(!code){state.couponCode='';state.couponPercent=0;state.couponExpiresAt='';recalculate();paintSummary();couponNotice.textContent='Cupón eliminado.';return;}
      couponBtn.disabled=true;couponNotice.textContent='Validando cupón…';
      try{
        const result=await window.LatamBfCouponQuote(code,state.date);
        if(!Number.isFinite(Date.parse(result.expiresAt)))throw new Error('La versión del servidor debe actualizarse para activar el contador.');
        state.couponCode=code;state.couponPercent=result.percent;state.couponExpiresAt=result.expiresAt;
        recalculate();paintSummary();
        couponNotice.textContent='';
      }catch(err){
        state.couponCode='';state.couponPercent=0;state.couponExpiresAt='';recalculate();paintSummary();
        couponNotice.textContent=err.message||'El cupón no está disponible.';
      }finally{
        if(state.requestKey)state.requestKey=requestKey();
        if(state.paymentMethod==='online')mountPayment();
        couponBtn.disabled=false;
      }
    });
    couponInput.addEventListener('input',()=>{
      if(paymentInProgress)return;
      if(couponInput.value.trim().toUpperCase()!==state.couponCode){
        state.couponCode='';state.couponPercent=0;state.couponExpiresAt='';recalculate();
        window.LatamBfShowCoupon($('#bkCouponPromoStatus'),0,'');
        if(state.requestKey)state.requestKey=requestKey();
        if(state.paymentMethod==='online'){
          // No crear una orden PayPal por cada tecla escrita.
          const cash=$('input[name="bkPaymentMethod"][value="pay_on_tour"]');
          if(cash)cash.checked=true;
          state.paymentMethod='pay_on_tour';
          $('#bkPayOnTour').hidden=false;$('#bkPayOnline').hidden=true;
          try{paypalButtons?.close?.();}catch(_){}
          $('#paypalButtons').replaceChildren();
          couponNotice.textContent='Aplica el cupón y después selecciona pagar online.';
        }
        $('#bkCouponSavingRow').hidden=true;$('#bkSumTotal').textContent=money(state.total);
        $('#bkPayAmount').textContent=money(state.due);
        couponNotice.textContent='';
      }
    });
    if(PRODUCT.kind==='package')modal.classList.add('booking-modal--package');
    else setupExperiencePickup();
    $('#bkLeadDays').textContent = String(CONFIG.minLeadDays);
    let lastFocused = null;

    function syncPackageSelection() {
      if (PRODUCT.kind !== 'package') return;
      const params = new URLSearchParams(location.search);
      const info = window.LatamPackageDetails?.getSelection?.();
      const source = info?.slug === PRODUCT.slug ? info : {
        date: params.get('fecha') || '', adults: Number(params.get('adults') || params.get('viajeros')),
        children: Number(params.get('children')), tier: null, occupancy: 'double', customHotel: '', flight: null
      };
      const minValue = $('#bkDate')?.dataset.min || '';
      const date = String(source.date || '');
      const dateValid=Boolean(parseISODate(date))&&(!minValue||date>=minValue);
      if(dateValid){
        state.date=date;$('#bkDate').value=date;
        $('#bkDateDisplay').textContent=formatBookingDate(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).replace(/^./,letter=>letter.toUpperCase());
      }else{state.date='';$('#bkDate').value='';}
      const paxValid=Number.isInteger(Number(source.adults))&&Number.isInteger(Number(source.children))&&
        Number(source.adults)>=1&&Number(source.children)>=0&&
        Number(source.adults)+Number(source.children)<=Math.min(Number(CONFIG.maxTravelers||12),9);
      if(paxValid){
        state.adults=Number(source.adults);state.children=Number(source.children);
        $('#bkAdults').value=String(state.adults);$('#bkChildren').value=String(state.children);
      }
      if (source.tier && PRODUCT.tiers.some(t=>t.code===source.tier)) {
        state.tier=source.tier;if($('#bkTier'))$('#bkTier').value=state.tier;
      }
      if (source.occupancy && ['single','double','matrimonial','triple','family'].includes(source.occupancy)) {
        state.occupancy=source.occupancy;if($('#bkOccupancy'))$('#bkOccupancy').value=state.occupancy;
      }
      state.customHotel=String(source.customHotel||'').slice(0,100);
      const alternative=source.hotelAlternative;
      const hasRate=state.customHotel&&alternative&&alternative.name===state.customHotel&&
        Number.isFinite(Number(alternative.stayTotal))&&Number(alternative.stayTotal)>0&&
        Number.isFinite(Number(alternative.supplement))&&Number(alternative.supplement)>=0&&
        alternative.checkIn===date&&Number(alternative.adults)===state.adults&&
        Number(alternative.children)===state.children&&alternative.nights>0;
      state.hotelAlternative=hasRate?{...alternative}:null;
      state.hotelSupplement=hasRate?round2(Number(alternative.supplement)):0;
      state.roomPlan=String(source.roomPlan||'').slice(0,120);
      state.couponCode=typeof source.couponCode==='string'?source.couponCode.slice(0,32):'';
       state.couponPercent=state.couponCode&&Number(source.couponPercent)>0?Number(source.couponPercent):0;
       state.couponExpiresAt=state.couponCode?String(source.couponExpiresAt||''):'';
      state.hotelQuotePending=Boolean(source.hotelQuotePending);
      if(state.hotelQuotePending){state.hotelSupplement=0;state.hotelAlternative=alternative?{...alternative,supplement:null,pending:true}:null;}
      const flight=source.flight;
      const compatible=flight&&Number.isFinite(Number(flight.displayedPrice))&&
        Number(flight.displayedPrice)>0&&date===state.date&&state.adults===Number(source.adults)&&
        state.children===Number(source.children);
      state.flightQuote=compatible?{...flight,arrival:date,adults:state.adults,children:state.children}:null;
      const online=$('input[name="bkPaymentMethod"][value="online"]');
      const cash=$('input[name="bkPaymentMethod"][value="pay_on_tour"]');
      if(online){
        // Los vuelos y las distribuciones no verificadas siguen sin cobro online.
        const extraUnverified=Boolean(state.flightQuote&&!state.flightQuote.quoteToken)||
          Boolean(state.customHotel&&!state.hotelQuotePending&&!state.hotelAlternative?.quoteToken);
        online.disabled=!onlineConfigured()||extraUnverified;
        const note=$('bkOnlineAvailability');
        if(note)note.textContent=!onlineConfigured()
          ?'Pago online temporalmente no disponible. Puedes solicitar la reserva sin pagar.'
          :extraUnverified
            ?'Actualiza la búsqueda para obtener una cotización verificable de vuelos y hotel.'
            :state.flightQuote||state.customHotel
              ?'Pago íntegro con PayPal · vuelos y hotel sujetos a disponibilidad y emisión manual.'
              :'Pago íntegro con PayPal · precio del paquete seleccionado.';
        if(online.disabled&&online.checked&&cash){cash.checked=true;state.paymentMethod='pay_on_tour'}
      }
      const summary=$('#bkPackageSelection');
      if(summary){
        summary.hidden=false;
        $('#bkPackageSelectionMain').textContent=
          (dateValid?formatBookingDate(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).replace(/^./,letter=>letter.toUpperCase()):'Fecha pendiente')+
          ' · '+(state.adults+state.children)+' viajero(s)';
        const hotel=state.customHotel||tierOptionLabel(getTier());
        const extras=[hotel,
          state.couponCode&&state.couponPercent>0?'Cupón promocional aplicado':'',
          state.roomPlan||occupancyLabel(state.occupancy),
          state.flightQuote?'Vuelos seleccionados desde '+state.flightQuote.origin:'Vuelos no añadidos'];
        const estimated=Number(source.totalEstimate);
        if(Number.isFinite(estimated)&&estimated>0)
          extras.push('Total a pagar '+money(estimated)+(state.hotelQuotePending?' · cambio de hotel pendiente, no incluido':''));
        $('#bkPackageSelectionDetail').textContent=extras.filter(Boolean).join(' · ');
      }
      return true; // El calendario del modal valida la fecha; abrir no depende de la preselección.
    }
    const open = () => {
      lastFocused=document.activeElement;
      if(!validatePickupOnPage())return;
      if(PRODUCT.kind==='package'&&!syncPackageSelection()){
        const field=document.getElementById('lxProductDate'),note=document.getElementById('lxProductQuoteNote');
        if(note)note.textContent='Selecciona una fecha de llegada y viajeros válidos en la ficha para reservar.';
        if(field){field.scrollIntoView({behavior:'smooth',block:'center'});field.focus();}
        else alert('Selecciona la fecha y viajeros en la ficha antes de reservar.');
        return;
      }
      modal.classList.add('is-open');document.body.style.overflow='hidden';
      try{
        recalculate();buildPassengers();prefillAccount();goToStep(1);
        $('#paxName0')?.focus();
      }catch(error){
        console.error('[LATAM] Error al abrir los datos de pasajeros:',error);
        showError('No fue posible iniciar el formulario. Cierra esta ventana y vuelve a abrir la reserva.');
      }
    };
    const close = () => { modal.classList.remove('is-open'); document.body.style.overflow=''; lastFocused?.focus?.(); };
    trigger.addEventListener('click', open);
    $$('[data-close-booking]', modal).forEach((button) => button.addEventListener('click', close));
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('is-open') && step !== 4) close(); });

    const minDate = new Date();
    minDate.setHours(12, 0, 0, 0);
    minDate.setDate(minDate.getDate() + CONFIG.minLeadDays);
    setupBookingCalendar(minDate);
    const refreshCounters = () => {
      const currentTotal = Number($('#bkAdults').value) + Number($('#bkChildren').value);
      $$('.booking-counter button').forEach((button) => {
        const input = document.getElementById(button.dataset.counter);
        const delta = Number(button.dataset.change);
        const nextValue = Number(input.value) + delta;
        button.disabled = nextValue < Number(input.min) || nextValue > Number(input.max) || (delta > 0 && currentTotal >= Number(CONFIG.maxTravelers || 12));
      });
    };
    $$('.booking-counter button').forEach((button) => button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.counter);
      if (!input || button.disabled) return;
      const nextValue = Math.max(Number(input.min), Math.min(Number(input.max), Number(input.value) + Number(button.dataset.change)));
      if (nextValue === Number(input.value)) return;
      input.value = String(nextValue);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }));
    ['#bkAdults','#bkChildren','#bkTier','#bkOccupancy'].forEach((selector) => $(selector)?.addEventListener('change', () => {
      const hasChangedHotel = state.tier !== ($('#bkTier')?.value || state.tier) ||
        state.occupancy !== ($('#bkOccupancy')?.value || state.occupancy);
      if(hasChangedHotel){state.customHotel='';state.hotelAlternative=null;state.hotelSupplement=0;}
      state.adults = Number($('#bkAdults').value); state.children = Number($('#bkChildren').value);
      state.tier = $('#bkTier')?.value || state.tier; state.occupancy = $('#bkOccupancy')?.value || state.occupancy; recalculate(); refreshCounters();
    }));
    refreshCounters();
    ['#bkAdults','#bkChildren'].forEach(selector=>$(selector)?.addEventListener('change',()=>buildPassengers()));

    $('#bkNext').addEventListener('click', async () => {
      if (step === 1) {
        if (!validateStep1() || !validateStep2()) return;
        try{
          saveStep2();saveStep1();
        }catch(err){
          console.error('[booking] No fue posible recoger datos del formulario:',err);
          showError('No pudimos preparar los datos de los viajeros. Revisa el formulario y vuelve a intentarlo.');
          return;
        }
        state.requestKey=requestKey();paintSummary();goToStep(3);updatePaymentMethod();
      }
    });
    const updatePaymentMethod = () => {
      state.paymentMethod = $('input[name="bkPaymentMethod"]:checked')?.value || 'pay_on_tour';
      $('#bkPayOnTour').hidden = state.paymentMethod !== 'pay_on_tour';
      $('#bkPayOnline').hidden = state.paymentMethod !== 'online';
      if (state.paymentMethod === 'online') mountPayment();
      clearError();
    };
    $$('input[name="bkPaymentMethod"]').forEach(radio => radio.addEventListener('change', updatePaymentMethod));
    $('#bkSubmitCash').addEventListener('click', async () => {
      if (paymentInProgress) return;
      if (!CONFIG.endpoint || CONFIG.endpoint.startsWith('PEGAR_AQUI')) {
        showError('El envío aún no está configurado. Debes publicar Google Apps Script y colocar su URL en catalog.json para recibir reservas por correo.');
        return;
      }
      paymentInProgress = true;
      $('#bkSubmitCash').disabled = true;
      $('#bkSubmitCash').textContent = 'Enviando solicitud…';
      try {
        state.paymentMethod = 'pay_on_tour';
        const response = await submitEmailOnly(payload());
        if (response.unverified) showUnverifiedConfirmation();
        else showConfirmation(response);
      } catch (error) {
        showError(error.message || 'No pudimos registrar tu solicitud. Inténtalo nuevamente.');
      } finally {
        paymentInProgress = false;
        $('#bkSubmitCash').disabled = false;
        $('#bkSubmitCash').textContent = 'Enviar solicitud de reserva';
      }
    });
    $('#bkCheckReceipt').addEventListener('click', async () => {
      const button = $('#bkCheckReceipt');
      if (button.disabled || !state.requestKey) return;
      button.disabled = true;
      button.textContent = 'Comprobando…';
      try {
        const result = await recheckEmailReceipt(state.requestKey);
        if (result) showConfirmation(result);
        else $('#bkDoneAccount').textContent = 'Todavía no obtenemos un acuse de Google. No repitas el envío; revisa la copia en tu correo o contacta a nuestro equipo.';
      } catch (error) {
        $('#bkDoneAccount').textContent = error.message || 'No fue posible completar la verificación.';
      } finally {
        button.disabled = false;
        button.textContent = 'Comprobar recepción';
      }
    });
    $('#bkBack').addEventListener('click', () => goToStep(1));
    modal.addEventListener('input', (e) => {
      const field = e.target.closest('.form-field');
      if (field?.classList.contains('has-error') && e.target.checkValidity()) { field.classList.remove('has-error'); e.target.setAttribute('aria-invalid','false'); }
    });
    document.addEventListener('latam:languagechange', () => {
      recalculate();
      if ($('#bkDate')?.value) $('#bkDateDisplay').textContent = formatBookingDate($('#bkDate').value, { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
      if (step === 3) paintSummary();
      if (step === 4 && state.confirmation) showConfirmation(state.confirmation);
    });
    recalculate();
    if(PRODUCT.kind==='package' && document.querySelector('.product-booking-card')){
      // La misma mejora visual y datos heredados se utiliza en todas las fichas de paquetes.
      if(!document.querySelector('link[href*="package-product-20261108.css"]')){
        const css=document.createElement('link');css.rel='stylesheet';
        css.href=BASE+'assets/css/package-product-20261108.css?v=20261110-lagunas-panamericano-v5';document.head.append(css);
      }
      const addUI=()=>{
        if(document.querySelector('script[data-lx-package-ui]'))return;
        const start=()=>{
          if(document.querySelector('script[data-lx-package-ui]'))return;
          const script=document.createElement('script');script.dataset.lxPackageUi='true';
          script.src=BASE+'assets/js/package-product-20261108.js?v=20261111-hotel-preserve';document.head.append(script);
        };
        if(window.LatamProductControls){start();return}
        const controls=document.createElement('script');
        controls.src=BASE+'assets/js/latam-product-controls.js?v=20261109-final-ui-1';
        controls.onload=start;
        controls.onerror=()=>{
          console.error('[LATAM] No se pudieron cargar los selectores de fecha y viajeros.');
        };
        document.head.append(controls);
      };
      if(window.LATAM_FLIGHTS_API_URL)addUI();
      else {
        const config=document.createElement('script');config.src=BASE+'assets/js/vuelos-config.js';
        config.onload=addUI;config.onerror=addUI;document.head.append(config);
      }
    }
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
