'use strict'

const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' }

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      const route = decodeURIComponent(url.pathname)
      if (route === '/') {
        res.writeHead(302, { Location: '/web/' + url.search })
        res.end()
        return
      }
      const relative = route === '/web/' ? 'web/index.html' : route.slice(1)
      const file = path.resolve(root, relative)
      const folder = relative.split('/')[0]
      if (!file.startsWith(root + path.sep) || !['web', 'core', 'assets'].includes(folder) ||
          relative.startsWith('assets/source/')) throw new Error('missing')
      let data = await fs.readFile(file)
      if (relative === 'web/style.css') {
        const scene = await fs.stat(path.join(root, 'assets/island.jpg')).catch(() => null)
        if (scene?.isFile()) data = data.toString('utf8').replace('--island-scene:none', '--island-scene:url("../assets/island.jpg")')
      }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
      res.end(data)
    } catch (_) {
      res.writeHead(404)
      res.end('Not found')
    }
  })
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173)
  createServer().listen(port, '127.0.0.1', () => console.log('试玩地址 http://127.0.0.1:' + port + '/web/'))
}

module.exports = createServer
