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
})
