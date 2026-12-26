'use strict'

const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8')
const wxOutput = path.join(root, 'deliverables/微信小游戏')
const webOutput = path.join(root, 'deliverables/小事栖岛试玩.html')
const scene = 'assets/island.jpg'

function build() {
  fs.mkdirSync(path.join(wxOutput, 'core'), { recursive: true })
  fs.mkdirSync(path.join(wxOutput, 'assets'), { recursive: true })
  for (const name of ['game.js', 'game.json', 'project.config.json']) {
    fs.copyFileSync(path.join(root, 'wx', name), path.join(wxOutput, name))
  }
  for (const name of ['core/game.js', 'core/art.js']) {
    fs.copyFileSync(path.join(root, name), path.join(wxOutput, name))
  }
  const source = path.join(root, scene)
  const hasScene = fs.existsSync(source)
  if (hasScene) fs.copyFileSync(source, path.join(wxOutput, scene))
  else fs.rmSync(path.join(wxOutput, scene), { force: true })
  fs.writeFileSync(path.join(wxOutput, 'core/scene.json'), JSON.stringify({ image: hasScene ? scene : null }))
  const background = hasScene ? 'url("data:image/jpeg;base64,' + fs.readFileSync(source).toString('base64') + '")' : 'none'
  const style = read('web/style.css').replace('--island-scene:none', '--island-scene:' + background)
  const scripts = ['core/game.js', 'core/art.js', 'web/app.js'].map(read).join('\n;\n').replace(/<\/script/gi, '<\\/script')
  const html = read('web/index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + style + '</style>')
    .replace(/  <script src="[^"]+" defer><\/script>\n/g, '')
    .replace('</body>', () => '<script>\n' + scripts + '\n</script>\n</body>')
  fs.writeFileSync(webOutput, html)
  return { wxOutput, webOutput }
}

if (require.main === module) {
  const output = build()
  console.log('试玩 HTML：' + output.webOutput)
  console.log('小游戏工程：' + output.wxOutput)
}
module.exports = build
