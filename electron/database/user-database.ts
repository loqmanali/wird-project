import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { USER_DATABASE_SCHEMA } from './schema'

export class UserDatabase {
  readonly database: DatabaseSync

  constructor(databasePath: string) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true })
    this.database = new DatabaseSync(databasePath)
    this.database.exec(USER_DATABASE_SCHEMA)
  }

  close(): void {
    this.database.close()
  }
}
