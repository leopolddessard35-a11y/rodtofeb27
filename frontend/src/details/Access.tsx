import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { copyText } from "../clipboard";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);

/** Set, change or remove the access code; the Mac itself never needs it. */
export function AccessPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const status = useQuery({ queryKey: ["auth"], queryFn: api.authStatus });
  const key = useQuery({ queryKey: ["access-key"], queryFn: api.accessKey, staleTime: Infinity });
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState("");
  const [fresh, setFresh] = useState(false);
  const done = (text: string) => {
    setCode("");
    setCurrent("");
    qc.invalidateQueries({ queryKey: ["auth"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    toast({ text });
  };
  const set = useMutation({
    mutationFn: () => api.setCode(code, current || undefined),
    onSuccess: () => {
      setFresh(true);
      done("Code enregistré ✓");
    },
  });
  const remove = useMutation({ mutationFn: () => api.removeCode(current || undefined), onSuccess: () => done("Code retiré") });
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => qc.invalidateQueries({ queryKey: ["auth"] }) });
  const rotate = useMutation({
    mutationFn: api.rotateKey,
    onSuccess: (r) => {
      qc.setQueryData(["access-key"], r);
      qc.removeQueries({ queryKey: ["widget-script"] });
      toast({ text: "Nouvelle clé créée. Mets à jour widget et raccourcis." });
    },
  });
  const isOn = !!status.data?.protected;
  const local = !!status.data?.local;
  const needCurrent = isOn && !local;
  const server = !!status.data?.server;
  const min = server ? 6 : 4;

  return (
    <>
      <div className="section">
        <p className="prose">
          {server
            ? "L'app tourne sur le serveur et elle est joignable depuis Internet : elle demande toujours un code, sur chaque appareil, une seule fois. Après plusieurs erreurs, la connexion se bloque de plus en plus longtemps."
            : isOn
            ? "L'app demande un code sur chaque appareil, une seule fois. Le Mac, ouvert sur localhost:8000, ne le demande jamais."
            : "Sans code, toute personne sur le même Wi-Fi que le Mac peut ouvrir l'app, voir tes données et les exporter. À la maison, c'est acceptable. À l'hôtel ou dans un train, mieux vaut un code."}
        </p>
      </div>
      <form
        className="section"
        onSubmit={(e) => {
          e.preventDefault();
          set.mutate();
        }}
      >
        <h3>{isOn ? "Changer le code" : "Choisir un code"}</h3>
        {needCurrent && (
          <div className="field">
            <label htmlFor="ac-current">Code actuel</label>
            <input id="ac-current" type="password" inputMode="numeric" placeholder="••••" autoComplete="current-password" value={current} onChange={(e) => setCurrent(digits(e.target.value))} />
          </div>
        )}
        <div className="field">
          <label htmlFor="ac-new">{isOn ? "Nouveau code" : "Code"}</label>
          <input id="ac-new" type="password" inputMode="numeric" placeholder={`${min} à 8 chiffres`} autoComplete="new-password" value={code} onChange={(e) => setCode(digits(e.target.value))} />
        </div>
        <button className="btn primary block" type="submit" disabled={code.length < min || (needCurrent && current.length < 4) || set.isPending}>
          {isOn ? "Changer le code" : "Activer le code"}
        </button>
        {isOn && <p className="prose muted" style={{ marginTop: 10 }}>Changer le code déconnecte les autres appareils.</p>}
      </form>

      {(fresh || isOn) && (
        <div className="section">
          <h3>Widget et raccourcis</h3>
          <p className="prose">
            Ils passent par une clé qui n'ouvre que leurs données du jour (pas l'export, ni les réglages).
            {fresh && " Une fois : recopie l'adresse du rappel pesée et le script du widget depuis Réglages › Guides, pour qu'ils contiennent la clé."}
          </p>
          <button className="btn small" onClick={() => toast({ text: copyText(key.data?.key ?? "") ? "Clé copiée" : "Copie impossible" })} disabled={!key.data}>Copier la clé</button>
          {" "}
          <button className="btn small ghost" onClick={() => rotate.mutate()} disabled={rotate.isPending}>Créer une nouvelle clé</button>
        </div>
      )}

      {isOn && (
        <div className="section">
          <h3>Autres actions</h3>
          {!local && <button className="btn small" onClick={() => logout.mutate()}>Oublier le code sur cet appareil</button>}
          {" "}
          {!server && <button className="btn small ghost" onClick={() => remove.mutate()} disabled={remove.isPending || (needCurrent && current.length < 4)}>Retirer le code</button>}
          {needCurrent && !server && <p className="prose muted" style={{ marginTop: 10 }}>Pour retirer le code, saisis d'abord le code actuel plus haut.</p>}
          {server
            ? <p className="prose muted" style={{ marginTop: 10 }}>Code oublié : sur le serveur, <code>~/RoadToFeb27/run.sh set-code</code> (voir docs/CLOUD.md).</p>
            : <p className="prose muted" style={{ marginTop: 10 }}>Code oublié : sur le Mac, <code>~/RoadToFeb27/run.sh access-reset</code>.</p>}
        </div>
      )}
    </>
  );
}
