export interface ScanResult {
  files: number;
  workouts_added: number;
  seen: number;
  known: number;
  waiting_icloud: number;
  unreadable: number;
  problems: string[];
  latest_workout: string | null;
  inbox_ready: boolean;
}

const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/** Says what the Mac found, so « rien » never hides the real reason. */
export function scanMessage(r: ScanResult): string {
  if (r.workouts_added > 0) return `${r.workouts_added} séance(s) ajoutée(s) ✓`;
  if (r.unreadable > 0) return "macOS empêche l'app de lire le dossier iCloud. Sur le Mac, lance ./run.sh disk-access et suis les 3 étapes affichées.";
  if (r.problems?.length) return `Le Mac voit le fichier mais ne peut pas l'utiliser : ${r.problems.join(" ; ")}`;
  if (r.waiting_icloud > 0) return "Le fichier est en cours de téléchargement par iCloud sur le Mac : réessaie dans une minute.";
  if (r.files > 0) return "Fichier lu, mais aucune nouvelle séance dedans. As-tu bien terminé la séance dans Liftosaur avant d'exporter ?";
  const last = r.latest_workout ? ` Dernière séance connue : ${DAY.format(new Date(`${r.latest_workout}T12:00:00`))}.` : "";
  if (r.known > 0) return `Fichier déjà importé, rien de plus récent dedans.${last} Si ta séance manque, refais un export après l'avoir terminée.`;
  if (!r.inbox_ready) return "Le Mac ne trouve pas le dossier iCloud Drive › RoadToFeb27. Utilise « Choisir l'export » ci-dessus.";
  return "Le Mac ne voit aucun fichier Liftosaur pour l'instant : iCloud ne l'a pas encore copié. Utilise « Choisir l'export » ci-dessus pour l'importer tout de suite.";
}
