import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const USERS_FILE = path.resolve(__dirname, '..', 'users.json')

function readUsersFile() {
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8')
    const data = JSON.parse(raw)
    if (Array.isArray(data)) return data
    return data.users ?? []
  } catch {
    return []
  }
}

function writeUsersFile(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify({ users }, null, 2) + '\n', 'utf8')
}

function usersApiMiddleware(req, res, next) {
  const url = req.url?.split('?')[0]
  if (url !== '/api/users') return next()

  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ users: readUsersFile() }))
    return
  }

  if (req.method === 'PUT') {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body)
        const users = Array.isArray(parsed) ? parsed : parsed.users
        if (!Array.isArray(users)) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: 'Expected { "users": [...] }' }))
          return
        }
        writeUsersFile(users)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: true }))
      } catch (err) {
        res.statusCode = 400
        res.end(JSON.stringify({ error: String(err) }))
      }
    })
    return
  }

  res.statusCode = 405
  res.end(JSON.stringify({ error: 'Method not allowed' }))
}

export function usersApiPlugin() {
  return {
    name: 'users-api',
    configureServer(server) {
      server.middlewares.use(usersApiMiddleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(usersApiMiddleware)
    },
  }
}
