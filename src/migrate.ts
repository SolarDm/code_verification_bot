import { resolve } from 'node:path'
import { runner } from 'node-pg-migrate'
import { getMigrationConfig } from './config.js'

const config = getMigrationConfig()

try {
    const applied = await runner({
        databaseUrl: config.db,
        dir: resolve(import.meta.dirname, '../migrations'),
        migrationsTable: 'schema_migrations',
        direction: 'up',
        singleTransaction: true,
        checkOrder: true,
    })

    console.log(`Applied migrations: ${applied.length}`)
} catch (error) {
     console.error('Migration failed:', error)
    process.exitCode = 1
}
