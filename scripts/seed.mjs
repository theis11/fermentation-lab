// Génère une sauvegarde de test à importer depuis Réglages › Importer.
// Usage : node scripts/seed.mjs [nombre de lots, 200 par défaut] [fichier de sortie]
import { writeFileSync } from 'node:fs'
import { seedData } from '../src/seed.ts'

const count = Number(process.argv[2] ?? 200)
const out = process.argv[3] ?? `fermentation-lab-test-${count}-lots.json`
const data = seedData(count, Date.now())
writeFileSync(out, JSON.stringify(data))
console.log(`${out} : ${data.lots.length} lots, ${data.events.length} événements.`)
