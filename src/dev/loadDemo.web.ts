import { DEMO_TABLES } from './demoData'

/**
 * The phone app's bundler (Metro) cannot lazy-load files from outside the mobile folder, so there the
 * small sample tables are bundled directly. Only `?demo` on a development server ever reads them.
 */
export const loadDemoTables = async () => DEMO_TABLES
