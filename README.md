# sp-sas-ticket-graf

Viser specer og tickets i [`navikt/sp-sas-issues`](https://github.com/navikt/sp-sas-issues/issues) som grafer, slik at det er lett å se hva som er klart, hva som pågår, og hva som venter på noe annet.

## Hva appen gjør

- **Forsiden** viser alle epicene med status for ticketene. Epicer der ingen issuer er oppdatert de siste 7 dagene, ligger i en sammenslått seksjon for inaktive epicer, og ferdige epicer ligger i en egen. Under epicene står de åpne avklaringene, gruppert etter hvilket fagområde som må svare, med ticketene hver av dem blokkerer.
- **En epic** vises som en graf over ticketene, med piler for avhengighetene og en boks per fase. Hver ticket er farget etter status og lenker til issuet på GitHub.
- **Et wayfinder-kart** (`/kart/<nummer>`) viser destinasjonen, frontieren med ticketen som er neste, det som pågår, grafen over ticketene, beslutningene så langt og det som ikke er spesifisert ennå. Kartene står også på forsiden.
- **Tidslinjen** viser når epicene ble levert.

Svarene fra GitHub mellomlagres i 10 minutter. Knappen «Hent på nytt» henter alt på nytt.

## Integrasjoner

- **Henter** issuer, labeler og avhengigheter fra GitHubs GraphQL-API, med et token som bare kan lese issuene i `navikt/sp-sas-issues` og `navikt/sp-gjenstaende`.

## Kjøre lokalt

Appen trenger et GitHub-token med lesetilgang til `navikt/sp-sas-issues`. Tokenet fra `gh` holder:

```sh
pnpm install
echo "GITHUB_TOKEN=$(gh auth token)" > .env.local
pnpm dev
```

Åpne <http://localhost:3000>.

Installer pre-commit-hooken med `pnpm run install-precommit-hooks`. Den retter og formaterer filene du committer, og kjører typesjekken.

Uten token kan du kjøre mot faste testdata i `fixtures/`:

```sh
pnpm dev:mock
```

## Slik leser appen issuene

Appen følger konvensjonene i [`docs/agents/issue-tracker.md`](https://github.com/navikt/sp-sas-meta/blob/main/docs/agents/issue-tracker.md) i sas-meta: labelen `epic:<slug>` samler en epic, `spec-issue` markerer specen, og GitHubs «blocked by» gir avhengighetene. En avklaring er et issue med labelen `avklaring:fag`, `avklaring:juridisk`, `avklaring:design` eller `avklaring:teknisk`, og blokkerer ticketene som venter på svaret. Issues med den gamle labelen `mangler-avklaring` vises som avklaringer uten type til de er migrert. Linjene `**Fase:**` og `**Repo:**` i issue-teksten gir fase og repo, og navnene på fasene hentes fra `## Faser` i specen. Mangler fasene, deler appen epicen ved utrullingene.

| Status            | Regel                                                                 |
| ----------------- | --------------------------------------------------------------------- |
| Ferdig            | Issuet er lukket                                                      |
| Mangler avklaring | Åpen avklaring, eller åpent med den gamle labelen `mangler-avklaring` |
| Pågår             | Åpent og tildelt noen                                                 |
| Blokkert          | Åpent, ikke tildelt og har åpne blokkeringer, også avklaringer        |
| Klar              | Åpent, ikke tildelt og uten åpne blokkeringer                         |

Detaljene står i `src/lib/tickets.ts`.

Et wayfinder-kart er et issue med labelen `wayfinder:map`. Ticketene er sub-issuene, med labelen `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling` eller `wayfinder:task`. Statusene følger tabellen over. Frontieren er ticketene med status Klar, og den første i rekkefølgen til sub-issuene er neste. Seksjonene `## Destination`, `## Decisions so far`, `## Not yet specified`, `## Notes` og `## Out of scope` hentes fra teksten i kartet. Detaljene står i `src/lib/wayfinder.ts`.

## Drift

Appen kjører bare i prod-gcp, i namespacet `tbd`, på <https://sas-epics.ansatt.nav.no>. Appen har ingen egen innlogging. Den er bare tilgjengelig gjennom ansatt-ingressen, som bare kan nås fra Navs nett.

`deploy.yml` tester, bygger imaget og deployer `deploy/prod.yml` ved push til `main`. Den kjører også hver onsdag, slik at imaget får nye sikkerhetsoppdateringer. Pull requests bygges og testes i `pull-requests.yml`. Dependabot oppdaterer avhengighetene, og `standard-dependabot-auto-merge.yml` merger alt unntatt major-oppdateringer av npm-pakker.

GitHub gir tokenet 5 000 GraphQL-poeng i timen, og kvoten deles med alle andre tokens til samme bruker. Forsiden henter bare det den trenger for å telle statusene og liste de åpne avklaringene, og grafen henter høyst 20 blokkeringer per ticket (`MAX_BLOCKERS` i `src/lib/github.ts`). Et kart henter høyst 50 tickets (`MAX_MAP_TICKETS`). Har en ticket eller et kart flere, logger appen en advarsel.

Appen leser `GITHUB_TOKEN` fra Nais-secreten `sp-sas-ticket-graf`. Tokenet deles med [sp-gjenstaende](https://github.com/navikt/sp-gjenstaende), så det trenger lesetilgang til issuene i både `navikt/sp-sas-issues` og `navikt/sp-gjenstaende`. Opprett secreten for teamet `tbd` i prod-gcp i [Nais Console](https://console.nav.cloud.nais.io) før første deploy.

### Fornye tokenet

Tokenet utløper etter 90 dager og må fornyes før det. Neste fornyelse: **3. februar 2027**.

1. Lag et nytt fine-grained token på GitHub under Settings → Developer settings → Fine-grained tokens:
    - Resource owner: `navikt`
    - Repository access: bare `navikt/sp-sas-issues` og `navikt/sp-gjenstaende`
    - Permissions: Issues: Read-only
    - Expiration: 90 dager
2. Vent til navikt har godkjent tokenet, hvis det kreves.
3. Oppdater `GITHUB_TOKEN` i secreten `sp-sas-ticket-graf` for teamet `tbd` i prod-gcp i [Nais Console](https://console.nav.cloud.nais.io).
4. Start poddene til begge appene på nytt slik at de leser det nye tokenet.
5. Oppdater datoen for neste fornyelse i denne README-en.

## Tester

```sh
pnpm test       # Vitest: statusregler, parsing, grafbygging og layout
pnpm test:e2e   # Playwright mot testdataene, bygger og starter appen selv
pnpm tsc && pnpm lint && pnpm format:check
```

Første gang må du kanskje installere nettleseren med `pnpm exec playwright install chromium`.

## Testdata

`fixtures/` inneholder svar fra GitHubs GraphQL-API. `epic-eksempel.json` er oppdiktet og dekker alle statusene, en ticket uten fase og blokkeringer fra andre epicer. `avklaringer.json` er oppdiktet og dekker hver gruppe på forsiden. `wayfinder-kart-eksempel.json` er et oppdiktet kart med alle ticket-typene, en ticket som pågår, en frontier og en blokkering utenfor kartet. De andre er øyeblikksbilder av ekte epicer.

`e2e/screenshots.mjs` tar skjermbilder av alle sidene mot en kjørende server på port 3100. Bruk det når du justerer utseendet.

## Teknikk

Next.js (App Router) med Tailwind, [React Flow](https://reactflow.dev/) for grafen og [elkjs](https://github.com/kieler/elkjs) for plasseringen av nodene. Kallene mot GitHub ligger i `src/lib/github.ts`, og reglene for status og graf i `src/lib/tickets.ts`.

## Henvendelser

Interne henvendelser kan sendes til [#sykepenger-værsågod](https://nav-it.slack.com/archives/C019637N90X) på Slack.
