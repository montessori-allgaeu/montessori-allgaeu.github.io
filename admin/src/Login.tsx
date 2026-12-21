import { useState } from "react";
import { api, errorText } from "./api";

export function Login({ invite, onEnrolled }: { invite: string | null; onEnrolled: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <main className="login-page">
      <div className="login-brand">
        MONTE <span>ALLGÄU</span>
      </div>
      <div className="login-content">
        <p className="eyebrow">Unsere Website gemeinsam pflegen</p>
        <h1>{invite ? "Willkommen an der Monte." : "Einfach aktuell halten."}</h1>
        <p>
          {invite
            ? "Richte deinen Passkey ein. Beim nächsten Besuch genügt die Bestätigung auf deinem Gerät."
            : "Termine, Menschen und alles, was Familien wissen sollen. Melde dich mit deinem Passkey an."}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button login-button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              if (invite) {
                await api.enroll(invite, "Mein Passkey");
                onEnrolled();
              } else await api.signIn();
            } catch (cause) {
              setError(errorText(cause));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Bitte auf deinem Gerät bestätigen …"
            : invite
              ? "Passkey einrichten"
              : "Mit Passkey anmelden"}
          <span aria-hidden="true">↗</span>
        </button>
        <p className="hint">
          {invite
            ? "Der Link ist nur einmal verwendbar. Du brauchst kein Passwort."
            : "Noch keinen Zugang oder Gerät verloren? Bitte einen Monte-Admin um einen Einrichtungslink."}
        </p>
        <a className="quiet-link" href="https://montessori-allgaeu.de">
          Zur Monte-Website ↗
        </a>
      </div>
      <p className="login-footer">Montessori-Gemeinschaft Allgäu</p>
    </main>
  );
}
