import { redirect } from 'next/navigation'

// La pagina è passata a /playoffs (visibile a tutti i GM): si tiene il vecchio indirizzo per i link salvati.
export default function LegacyPlayoffsPage() {
  redirect('/playoffs')
}
