"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowRight, CalendarDays, CarFront, Clock3, Leaf, MapPin, Users } from "lucide-react";

const SIMULATION_WEEKS = 46;
const COST_PER_KM = 0.18;
const CO2_PER_KM = 0.125;
const ROUTE_CITIES = [
  "Matera", "Lecce", "Corato", "Andria", "Barletta", "Modugno", "Trani", "Altamura",
  "Molfetta", "Giovinazzo", "Monopoli", "Polignano a Mare", "Bitonto", "Gravina in Puglia",
  "Taranto", "Brindisi", "Foggia", "Cerignola", "Putignano", "Conversano", "Ruvo di Puglia",
  "Bisceglie", "Canosa di Puglia", "Terlizzi", "Acquaviva delle Fonti",
];
const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven"];

function ThermalBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !context) return;

    const width = 144;
    const height = 96;
    canvas.width = width;
    canvas.height = height;
    const image = context.createImageData(width, height);
    const pixels = image.data;
    const colors = [
      [15, 17, 18],
      [15, 17, 18],
      [191, 76, 48],
      [239, 157, 89],
      [55, 174, 117],
      [57, 138, 187],
      [229, 228, 210],
    ];
    const stops = [0, 0.36, 0.46, 0.54, 0.63, 0.75, 1];

    const draw = (time: number) => {
      const animationTime = time * 0.00022;
      let pointer = 0;
      for (let y = 0; y < height; y++) {
        const ny = y / height;
        for (let x = 0; x < width; x++) {
          const nx = x / width;
          const warpedX = nx + 0.14 * Math.sin(ny * 4.2 + animationTime);
          const warpedY = ny + 0.16 * Math.cos(nx * 3.6 - animationTime * 0.8);
          const wave =
            Math.sin((warpedX * 3.1 + warpedY * 2.4) * Math.PI + animationTime) * 0.48 +
            Math.cos((warpedX * 2.2 - warpedY * 3.5) * Math.PI - animationTime) * 0.34 +
            Math.sin(Math.hypot(nx - 0.55, ny - 0.45) * 6.5 - animationTime) * 0.18;
          const intensity = Math.min(1, Math.max(0, Math.pow(1 - Math.abs(wave), 1.45)));
          let stop = 0;
          while (stop < stops.length - 2 && intensity > stops[stop + 1]) stop++;
          const progress = (intensity - stops[stop]) / (stops[stop + 1] - stops[stop]);
          const eased = progress * progress * (3 - 2 * progress);
          for (let channel = 0; channel < 3; channel++) {
            pixels[pointer++] = Math.round(
              colors[stop][channel] + (colors[stop + 1][channel] - colors[stop][channel]) * eased,
            );
          }
          pixels[pointer++] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    if (reducedMotion) {
      draw(0);
    } else {
      const animate = (time: number) => {
        draw(time);
        frame = window.requestAnimationFrame(animate);
      };
      frame = window.requestAnimationFrame(animate);
    }

    return () => window.cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvasRef} className="landing__canvas" aria-hidden="true" />;
}

export function SaliSuVetrina() {
  const [distance, setDistance] = useState(40);
  const [days, setDays] = useState(3);
  const [scheduleDays, setScheduleDays] = useState(["Lun", "Mer", "Gio"]);
  const [scheduleCity, setScheduleCity] = useState("Modugno");
  const annualKm = distance * days * SIMULATION_WEEKS;
  const annualSaving = Math.round((annualKm * COST_PER_KM) / 2);
  const avoidedCo2 = Math.round(annualKm * CO2_PER_KM);
  const euro = new Intl.NumberFormat("it-IT").format(annualSaving);
  const co2 = new Intl.NumberFormat("it-IT").format(avoidedCo2);

  function toggleWeekday(day: string) {
    setScheduleDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day],
    );
  }

  return (
    <main className="landing">
      <ThermalBackdrop />
      <div className="landing__veil" aria-hidden="true" />

      <section className="landing__hero" aria-labelledby="landing-title">
        <div className="landing__hero-content">
          <h1 id="landing-title"><span>SaliSu</span><em>Il tragitto condiviso.</em></h1>
          <p className="landing__lead">
            Trova colleghi sulla tua strada, organizza i giorni in presenza e condividi le spese
            reali del viaggio verso Deloitte Bari.
          </p>
          <div className="landing__actions">
            <a className="landing__primary-link" href="#tratte">
              Esplora le tratte <MapPin size={17} aria-hidden="true" />
            </a>
            <a className="landing__text-link" href="#organizza">
              Organizza il tragitto <ArrowDownRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="landing__hero-note" aria-hidden="true">
          <span>La tua città</span><i /><span>La tua strada</span><i /><span>Insieme</span>
        </div>
        <a className="landing__scroll-cue" href="#tratte" aria-label="Scorri alle tratte">
          <span />
        </a>
      </section>

      <section className="landing__pilot landing__section" id="tratte" aria-labelledby="pilot-title">
        <div className="landing__pilot-intro">
          <p className="landing__eyebrow">La Puglia, in movimento</p>
          <h2 id="pilot-title">La tua strada incontra la nostra.</h2>
          <p>
            Il pilota parte da Deloitte Bari e guarda alle città di chi ogni giorno raggiunge la
            sede. Le tratte si allargano man mano che si uniscono nuove persone.
          </p>
        </div>
        <div className="landing__routes">
          <div className="landing__route-heading"><MapPin size={16} aria-hidden="true" /><span>Da dove si parte</span></div>
          <div className="landing__route-stream" aria-label={`Alcuni esempi di città: ${ROUTE_CITIES.join(", ")}`}>
            {[0, 1].map((copy) => (
              <div className="landing__route-track" key={copy} aria-hidden={copy === 1}>
                {ROUTE_CITIES.map((city, index) => (
                  <span key={`${copy}-${city}`}>{city}<i>{index === ROUTE_CITIES.length - 1 ? "" : " · "}</i></span>
                ))}
              </div>
            ))}
          </div>
          <p className="landing__route-caption">Matera, Lecce, Corato, Andria, Barletta e tante altre. La disponibilità dipende dalle corse pubblicate.</p>
        </div>
      </section>

      <section className="landing__planner landing__section" id="organizza" aria-labelledby="planner-title">
        <div className="landing__planner-copy">
          <p className="landing__eyebrow">Una settimana, fatta a modo tuo</p>
          <h2 id="planner-title">Presenze e partenze, già organizzate.</h2>
          <p>
            Indica i giorni in cui vai in sede, imposta l’orario e pianifica una partenza ricorrente.
            Così chi fa la tua stessa strada può coordinarsi con te.
          </p>
          <a className="landing__text-link" href="#come-funziona">Scopri come funziona <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
        <div className="landing__week-card" aria-label="Anteprima interattiva di una settimana di presenze">
          <div className="landing__week-card-art">
            <div className="landing__week-card-top"><span>DELOITTE BARI · NEXTHUB</span><span>LA TUA SETTIMANA</span></div>
            <svg viewBox="0 0 360 70" role="img" aria-label={`Percorso da ${scheduleCity} a Bari`}>
              <path d="M16 48 C 82 48, 96 18, 174 18 C 248 18, 266 48, 344 18" />
              <circle cx="16" cy="48" r="5" /><circle cx="174" cy="18" r="5" /><circle cx="344" cy="18" r="5" />
            </svg>
            <div className="landing__week-route"><span>{scheduleCity}</span><i /><strong>Bari</strong></div>
          </div>
          <div className="landing__week-content">
            <div className="landing__week-days">
              <div className="landing__week-label"><CalendarDays size={15} aria-hidden="true" /> Giorni in presenza</div>
              <div className="landing__day-picker" role="group" aria-label="Seleziona i giorni in presenza">
                {WEEKDAYS.map((day) => (
                  <button
                    aria-pressed={scheduleDays.includes(day)}
                    className={scheduleDays.includes(day) ? "is-selected" : ""}
                    key={day}
                    onClick={() => toggleWeekday(day)}
                    type="button"
                  >{day}</button>
                ))}
              </div>
            </div>
            <div className="landing__week-settings">
              <label><span>Città di partenza</span>
                <select value={scheduleCity} onChange={(event) => setScheduleCity(event.target.value)}>
                  {ROUTE_CITIES.slice(0, 12).map((city) => <option key={city}>{city}</option>)}
                </select>
              </label>
              <label><span><Clock3 size={14} aria-hidden="true" /> Orario di partenza</span>
                <input aria-label="Orario di partenza" type="time" defaultValue="08:15" />
              </label>
            </div>
            <div className="landing__week-summary">
              <span>{scheduleDays.length ? `${scheduleDays.length} giorni programmati` : "Seleziona i giorni"}</span>
              <span>Partenza da concordare</span>
            </div>
          </div>
        </div>
        <p className="landing__week-note">Anteprima interattiva: le selezioni qui non vengono salvate.</p>
      </section>

      <section className="landing__principles landing__section" id="come-funziona" aria-labelledby="principles-title">
        <div className="landing__section-heading">
          <p className="landing__eyebrow">Poche regole, chiare</p>
          <h2 id="principles-title">Condividere, senza complicare.</h2>
        </div>
        <div className="landing__principle-list">
          <article className="landing__principle">
            <span className="landing__principle-icon"><Users size={20} aria-hidden="true" /></span>
            <div><h3>Colleghi sulla stessa tratta</h3><p>Trova persone che partono dalla tua zona e raggiungono la sede di Bari.</p></div>
            <span className="landing__principle-number">01</span>
          </article>
          <article className="landing__principle">
            <span className="landing__principle-icon"><CarFront size={20} aria-hidden="true" /></span>
            <div><h3>Accordi direttamente in chat</h3><p>Coordinate orari, punto di incontro e dettagli del viaggio insieme.</p></div>
            <span className="landing__principle-number">02</span>
          </article>
          <article className="landing__principle">
            <span className="landing__principle-icon"><Leaf size={20} aria-hidden="true" /></span>
            <div><h3>Spese reali, divise con chiarezza</h3><p>Niente crediti o commissioni: conducenti e passeggeri si accordano sui costi del tragitto.</p></div>
            <span className="landing__principle-number">03</span>
          </article>
        </div>
      </section>

      <section className="landing__calculator landing__section" id="simulatore" aria-labelledby="calculator-title">
        <div className="landing__calculator-copy">
          <p className="landing__eyebrow">Fai una stima</p>
          <h2 id="calculator-title">Quanto può cambiare il tuo tragitto?</h2>
          <p>Regola distanza e giorni in ufficio per una simulazione annuale basata sulle tue abitudini.</p>
          <div className="landing__assumptions">
            <span>46 settimane lavorative</span>
            <span>0,18 € per km</span>
            <span>Costi divisi a metà</span>
          </div>
        </div>
        <div className="landing__calculator-panel">
          <div className="landing__range-control">
            <div className="landing__range-label">
              <label htmlFor="distance-range">Distanza giornaliera A/R</label>
              <output htmlFor="distance-range">{distance} km</output>
            </div>
            <input
              id="distance-range"
              type="range"
              min="10"
              max="130"
              step="5"
              value={distance}
              onChange={(event) => setDistance(Number(event.target.value))}
            />
            <div className="landing__range-scale"><span>10 km</span><span>130 km</span></div>
          </div>
          <div className="landing__range-control">
            <div className="landing__range-label">
              <label htmlFor="days-range">Giorni in ufficio</label>
              <output htmlFor="days-range">{days} {days === 1 ? "giorno" : "giorni"}</output>
            </div>
            <input
              id="days-range"
              type="range"
              min="1"
              max="5"
              step="1"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
            />
            <div className="landing__range-scale"><span>1 giorno</span><span>5 giorni</span></div>
          </div>
          <div className="landing__results" aria-live="polite">
            <div><span>Risparmio potenziale / anno</span><strong>€ {euro}</strong></div>
            <div><span>CO₂ potenzialmente evitata / anno</span><strong>{co2} <small>kg</small></strong></div>
          </div>
          <p className="landing__disclaimer">
            Simulazione indicativa, non un dato consuntivo. Stima basata su 0,18 €/km, divisione
            al 50%, 46 settimane e 0,125 kg CO₂/km; i risultati reali dipendono da percorso,
            veicolo e accordi tra passeggeri.
          </p>
        </div>
      </section>

      <footer className="landing__footer">
        <div className="landing__footer-main">
          <div><strong>SaliSu</strong><span>Un tragitto migliore comincia in compagnia.</span></div>
          <nav aria-label="Link informativi">
            <a href="#tratte">Le tratte</a>
            <a href="#come-funziona">Come funziona</a>
            <a href="#simulatore">Simulatore</a>
          </nav>
          <a className="landing__footer-brand" href="/login" aria-label="SaliSu, area riservata">
            SaliSu <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="landing__footer-bottom">
          <span>© 2026 SaliSu · Pilota Deloitte Bari</span>
          <span>Spese condivise, accordi trasparenti.</span>
        </div>
      </footer>
    </main>
  );
}