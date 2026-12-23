import React, { useState } from "react";
import { useApp } from "../App";
import {
  preferenceKey,
  readPreference,
  writePreference,
} from "../collectorTools";
export default function GettingStarted({ count, force = false }) {
  const { session } = useApp();
  const key = preferenceKey(session, "welcome");
  const [dismissed, setDismissed] = useState(() => readPreference(key, false));
  if (!force && (count !== 0 || dismissed)) return null;
  return (
    <section className="panel getting-started" aria-labelledby="welcome-title">
      <h2 id="welcome-title">Koleksiyonuna üç adımda başla</h2>
      <p>
        <strong>Çeşit</strong>, katalogdaki belirli yıl, renk ve jant sürümüdür.{" "}
        <strong>Fiziksel kopya</strong>, elindeki araçtır. Aynı çeşitten iki
        aracın varsa bir çeşit, iki fiziksel kopyan olur.
      </p>
      <ol className="getting-started-steps">
        <li>
          <h3>Doğru çeşidi bul</h3>
          <p>
            Katalogda ara veya kartonetli/kartonetsiz aracının fotoğrafıyla
            başla. Benzer araçları karşılaştır.
          </p>
          <a className="button" href="#catalog">
            Kataloğu aç
          </a>{" "}
          <a className="button" href="#scan">
            Fotoğrafla ara
          </a>
        </li>
        <li>
          <h3>Fiziksel kopyanı kaydet</h3>
          <p>
            Araç detayında “Koleksiyonuma Ekle”yi seç. Ambalaj, kondisyon ve
            alış bilgilerini doldur; bilmediklerini boş bırak.
          </p>
          <a className="button" href="#collection">
            Koleksiyonum
          </a>
        </li>
        <li>
          <h3>İstek listeni oluştur</h3>
          <p>
            Almayı düşündüğün araçları listene ekle. Edindiğinde “Satın Aldım”
            ile fiziksel kopyanı kaydet.
          </p>
          <a className="button" href="#lists">
            Listelerim
          </a>
        </li>
      </ol>
      {!force && (
        <button
          onClick={() => {
            writePreference(key, true);
            setDismissed(true);
          }}
        >
          Rehberi kapat
        </button>
      )}
      <p className="muted">
        Bu rehbere Diğer → Yardım ve Gizlilik üzerinden tekrar ulaşabilirsin.
      </p>
    </section>
  );
}
