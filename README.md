# Statecraft

The newest research from SCImago-ranked Political Science and International Relations journals (Q1 to Q4, 677 journals), plus world politics news. Filter by date, journal rank, journal and 29 IR topics. Save articles to a Library in your browser and export them to BibTeX or RIS (Zotero, Mendeley).

- Papers: Crossref (publishers' own metadata), newest first. Journal list and ranks: SCImago 2025, Political Science and International Relations.
- News: Google News RSS, Bing News RSS and outlet feeds.
- No AI, no accounts, no database. The Library lives in the browser (localStorage).

## Run locally
npm install
npm run dev

## Deploy
Import the repository on Vercel (framework: Next.js). Optional environment variable: `CROSSREF_MAILTO` (an email address; Crossref answers faster for requests that include one).

## Update the journal list
Download the CSV from https://www.scimagojr.com/journalrank.php?category=3320&type=j ("Download data") and convert it with the desktop app's `scripts/scimago.py` into `data/journals.json`.
