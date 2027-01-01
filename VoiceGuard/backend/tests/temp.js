const { realpathSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { basename, dirname } = require('node:path')

// Only remove a test-owned directory immediately below this process's temporary root.
function cleanFixture(folder) {
  const path = realpathSync(folder)
  if (
    dirname(path) !== realpathSync(tmpdir()) ||
    !/^vg-(jest|legacy)-[a-zA-Z0-9]{6}$/.test(basename(path))
  )
    throw Error('Unexpected test folder')
  rmSync(path, { recursive: true, maxRetries: 4 })
}
module.exports = { cleanFixture }
