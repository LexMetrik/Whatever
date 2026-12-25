// @shard-gruppe: 1
// Fristenrechner: der einfache Rechner OBEN und die Formulare UNTEN sind entkoppelt (25.12.2026, RV-104–106, RV-121).
// Ein Formular übernimmt die Werte von oben genau einmal, wenn es geöffnet wird; danach nur über den Knopf «Werte von
// oben übernehmen». Bis dahin flossen die Werte laufend nach unten (Auftrag David 1.9.2026) und überschrieben Vorlagen.
import { test, expect, type Page } from '@playwright/test'

const laengeOben = (page: Page) => page.locator('input[type="number"]').first()
const laengeUnten = (page: Page) => page.locator('input[type="number"]').nth(1)
const reiter = (page: Page, name: string) => page.getByRole('tab', { name })
const uebernehmen = (page: Page) => page.getByRole('button', { name: 'Werte von oben übernehmen' }).click()

test.describe('Fristenrechner: Übernahme der Werte von oben', () => {
  test('oben geändert: unten bleibt alles stehen; der Knopf übernimmt Werte und Verfahren samt Rechenweg', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    await expect(laengeUnten(page)).toHaveValue('10')
    await page.getByRole('radio', { name: 'Gerichtsferien (ZPO)' }).check()
    await laengeOben(page).fill('8')
    await expect(page.locator('#lc-ergebnis-einfach')).toBeVisible()
    await expect(reiter(page, 'Allgemein (Vertrag/OR)')).toHaveAttribute('aria-selected', 'true')
    await expect(laengeUnten(page)).toHaveValue('10')
    await uebernehmen(page)
    await expect(reiter(page, 'Zivilprozess (ZPO)')).toHaveAttribute('aria-selected', 'true')
    await expect(laengeUnten(page)).toHaveValue('8')
    await page.getByRole('button', { name: /Rechenweg/ }).click()
    await expect(page.getByText(/Tagesfrist von 8 Tagen/)).toBeVisible()
  })

  test('Reiter öffnen übernimmt die Werte von oben einmal', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    await laengeOben(page).fill('8')
    await reiter(page, 'Betreibung (SchKG)').click()
    await expect(laengeUnten(page)).toHaveValue('8')
    await laengeOben(page).fill('9')
    await expect(laengeOben(page)).toHaveValue('9')
    await expect(laengeUnten(page)).toHaveValue('8')
  })

  test('Hash folgt dem Reiter — Reload rechnet im richtigen Regime weiter (GP-Befund B1)', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    await page.getByRole('radio', { name: 'Gerichtsferien (ZPO)' }).check()
    await laengeOben(page).fill('8')
    await uebernehmen(page)
    await expect(page).toHaveURL(/#zpo$/)
    // Der Live-URL-Sync des Formulars trägt die Länge in die Query …
    await expect(page).toHaveURL(/l=8/)
    // … und nach dem Reload steht dieselbe Rechnung im selben Regime.
    await page.reload()
    await expect(reiter(page, 'Zivilprozess (ZPO)')).toHaveAttribute('aria-selected', 'true')
    await expect(laengeUnten(page)).toHaveValue('8')
  })

  test('geteilter Link bleibt unangetastet, was immer oben geschieht (GP-Befund B2)', async ({ page }) => {
    await page.goto('/rechner/tagerechner?e=2025-03-03&u=tage&l=20&v=ordentlich&k=BE&n=gesetzlich#zpo')
    await expect(reiter(page, 'Zivilprozess (ZPO)')).toHaveAttribute('aria-selected', 'true')
    await expect(laengeUnten(page)).toHaveValue('20')
    await page.getByRole('radio', { name: 'Keine Ferien' }).check()
    await page.getByLabel('Kanton (Feiertage)').first().selectOption('AG')
    await laengeOben(page).fill('8')
    await expect(reiter(page, 'Zivilprozess (ZPO)')).toHaveAttribute('aria-selected', 'true')
    await expect(laengeUnten(page)).toHaveValue('20')
    await expect(page.getByLabel('Gerichtsort (Kanton)')).toHaveValue('BE')
    await expect(page.locator('input[placeholder="TT.MM.JJJJ"]').nth(1)).toHaveValue('03.03.2025')
  })

  test('Vorlage aus der Suche bleibt gewählt, bis ein Feld davon geändert wird', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    await laengeOben(page).fill('8')
    await reiter(page, 'Zivilprozess (ZPO)').click()
    await page.locator('#preset-suche').fill('Berufung')
    await page.getByRole('button', { name: /Berufung \(ordentlich\)/ }).click()
    await expect(laengeUnten(page)).toHaveValue('30')
    await laengeOben(page).fill('9')
    const vorlage = page.getByLabel('Frist-Vorlage')
    await expect(vorlage).toHaveValue('berufung')
    await expect(laengeUnten(page)).toHaveValue('30')
    await laengeUnten(page).fill('29')
    await expect(vorlage).toHaveValue('')
    await laengeUnten(page).fill('30')
    await expect(vorlage).toHaveValue('berufung')
  })

  test('Chip «Tagesfrist» ist nur neben Tagen gedrückt', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    const chip = page.getByRole('button', { name: 'Tagesfrist (Kalendertage)' })
    await expect(chip).toHaveAttribute('aria-pressed', 'false')
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('Einheit', { exact: true }).last().selectOption('monate')
    await expect(chip).toHaveAttribute('aria-pressed', 'false')
  })

  // Sechste Gegenprüfung (25.12.2026): Neuladen und geteilter Link zeigen genau das, was dastand.
  const enden = (page: Page) => page.locator('#lc-ergebnis-schkg').getByText(/^\d\d\.\d\d\.\d{4} · 24\.00 Uhr$/)
  const tage = async (page: Page, ...werte: string[]) => {
    for (const [i, x] of werte.entries()) await page.locator('input[placeholder="TT.MM.JJJJ"]').nth(i).fill(x)
  }

  test('F1: zugeklappter zweiter Zeitraum (Art. 188 SchKG) kommt nach dem Neuladen nicht zurück', async ({ page, context }) => {
    await page.goto('/rechner/schkg-fristen')
    await page.getByRole('button', { name: 'Konkurs', exact: true }).click()
    await page.getByLabel(/^Frist-Vorlage/).selectOption('konkursbegehren_wechsel')
    const haken188 = page.getByRole('checkbox', { name: /Art\. 188 Abs\. 2 SchKG/ })
    await haken188.check()
    await tage(page, '07.03.2026', '10.03.2026', '20.03.2026', '01.04.2026', '30.04.2026')
    await expect(enden(page)).toHaveText(['18.05.2026 · 24.00 Uhr'])
    await haken188.uncheck()
    await page.getByLabel(/^Frist-Vorlage/).selectOption('')
    const haken88 = page.getByRole('checkbox', { name: /Art\. 88 Abs\. 2 \/ Art\. 166 Abs\. 2 SchKG/ })
    await haken88.check()
    await expect(enden(page)).toHaveText(['20.04.2026 · 24.00 Uhr'])
    await expect(page).toHaveURL(/ha=1/)
    await expect(page).not.toHaveURL(/h2v=/)
    const neu = await context.newPage()
    await neu.goto(page.url())
    await page.reload()
    for (const p of [page, neu]) {
      await expect(enden(p)).toHaveText(['20.04.2026 · 24.00 Uhr'])
      await expect(p.getByRole('checkbox', { name: /Art\. 88 Abs\. 2 \/ Art\. 166 Abs\. 2 SchKG/ })).toBeChecked()
    }
  })

  test('F2: die Hemmungs-Regel und beide Fristen bleiben nach dem Neuladen, auch mit geändertem Regime', async ({ page, context }) => {
    await page.goto('/rechner/schkg-fristen')
    await page.getByRole('button', { name: 'Konkurs', exact: true }).click()
    await page.getByLabel(/^Frist-Vorlage/).selectOption('konkursbegehren_wechsel')
    await page.getByRole('checkbox', { name: /Art\. 188 Abs\. 2 SchKG/ }).check()
    await tage(page, '07.03.2026', '10.03.2026', '20.03.2026')
    await page.getByLabel(/^Rechtsnatur/).selectOption('klagefrist')
    await expect(page).toHaveURL(/n=klagefrist.*hn=art188/)
    const neu = await context.newPage()
    await neu.goto(page.url())
    await page.reload()
    for (const p of [page, neu]) {
      await expect(enden(p)).toHaveText(['20.04.2026 · 24.00 Uhr'])
      await expect(p.getByRole('checkbox', { name: /Art\. 188 Abs\. 2 SchKG/ })).toBeChecked()
    }
    // Alter Link (Stand vor dem 25.12.2026): Doppelfrist mit geändertem Regime zeigt weiter beide Fristen.
    await page.goto('/rechner/schkg-fristen?e=2026-03-07&u=tage&l=10&m=kein&n=verwirkung&k=ZH&a=Pf%C3%A4ndung&ph=verwertung&p=verwertung_beweglich&ha=0&ra=0')
    await expect(enden(page)).toHaveText(['08.04.2026 · 24.00 Uhr', '08.03.2027 · 24.00 Uhr'])
  })

  test('oben BGG: Das ZPO-Formular sagt, dass es nach ZPO rechnet, solange es das tut', async ({ page }) => {
    await page.goto('/rechner/tagerechner')
    await reiter(page, 'Zivilprozess (ZPO)').click()
    await page.getByRole('radio', { name: 'BGG-Stillstand (Bundesgericht)' }).check()
    const satz = page.getByRole('status').filter({ hasText: 'nicht nach dem Fristenregime' })
    await expect(satz).toHaveCount(0)
    await uebernehmen(page)
    await expect(satz).toContainText('Dieses Formular rechnet nach ZPO')
    await page.getByRole('button', { name: 'Schiedsverfahren', exact: true }).click()
    await page.getByLabel('Frist-Vorlage').selectOption('schied_bger')
    await expect(satz).toHaveCount(0)
  })

  // RV-156: Formular und «Ereignis-Fristen» stehen beide in der Adresse, jedes mit seinen eigenen Angaben.
  test('zwei Werkzeuge auf einer Seite: Nach dem Neuladen behält jedes Datum und Kanton', async ({ page, context }) => {
    await page.goto('/rechner/zpo-fristen')
    const teile = (p: Page) => {
      const block = p.getByRole('region', { name: 'Ereignis-Fristen' })
      return {
        kanton: p.getByLabel('Gerichtsort (Kanton)'), datum: p.locator('input[placeholder="TT.MM.JJJJ"]').first(),
        blockKanton: block.getByLabel('Kanton'), blockDatum: block.locator('input[placeholder="TT.MM.JJJJ"]'),
      }
    }
    const t = teile(page)
    await t.kanton.selectOption('GE')
    await t.datum.fill('07.03.2026')
    await t.blockKanton.selectOption('SO')
    await t.blockDatum.fill('10.04.2026')
    await expect(page).toHaveURL(/\?e=2026-03-07&.*&k=GE&.*&ef\.k=SO&ef\.zu=2026-04-10/)
    const neu = await context.newPage()
    await neu.goto(page.url())
    await page.reload()
    for (const p of [page, neu]) {
      const n = teile(p)
      await expect(n.kanton).toHaveValue('GE')
      await expect(n.datum).toHaveValue('07.03.2026')
      await expect(n.blockKanton).toHaveValue('SO')
      await expect(n.blockDatum).toHaveValue('10.04.2026')
    }
    await t.datum.fill('17.03.2026') // 30 Tage: 1.5. ist in SO Feiertag, in GE nicht
    await expect(page.locator('#lc-ergebnis-zpo')).toContainText('01.05.2026')
  })
})
