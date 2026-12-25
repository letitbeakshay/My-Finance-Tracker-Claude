/** Dev server only: the sample tables, loaded on demand so the web app's normal bundle does not carry them. */
export const loadDemoTables = () => import('./demoData').then((m) => m.DEMO_TABLES)
