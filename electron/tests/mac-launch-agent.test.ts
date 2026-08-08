import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildMacLaunchAgentPlist,
  buildMacProgramArguments,
  macLaunchAgentLabel,
} from '../services/mac-launch-agent-scheduler'

test('labels are namespaced separately for packaged and development builds', () => {
  assert.equal(macLaunchAgentLabel(true, 'session'), 'com.wird.desktop.session')
  assert.equal(macLaunchAgentLabel(true, 'pre-session'), 'com.wird.desktop.pre-session')
  assert.equal(macLaunchAgentLabel(false, 'session'), 'com.wird.desktop.dev.session')
  assert.equal(macLaunchAgentLabel(false, 'pre-session'), 'com.wird.desktop.dev.pre-session')
})

test('packaged builds relaunch the bundle through open -n so argv reaches second-instance', () => {
  const args = buildMacProgramArguments({
    isPackaged: true,
    bundlePath: '/Applications/Wird.app',
    execPath: '/Applications/Wird.app/Contents/MacOS/Wird',
    appPath: '/Applications/Wird.app/Contents/Resources/app.asar',
    argument: '--open-session=12',
  })
  assert.deepEqual(args, [
    '/usr/bin/open',
    '-n',
    '-a',
    '/Applications/Wird.app',
    '--args',
    '--open-session=12',
  ])
})

test('development builds launch the electron binary against the project directory', () => {
  const args = buildMacProgramArguments({
    isPackaged: false,
    bundlePath: '/unused',
    execPath: '/repo/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron',
    appPath: '/repo',
    argument: '--pre-session=7',
  })
  assert.deepEqual(args, [
    '/repo/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron',
    '/repo',
    '--pre-session=7',
  ])
})

test('plist carries the label, the arguments in order, and the local calendar interval', () => {
  const plist = buildMacLaunchAgentPlist({
    label: 'com.wird.desktop.session',
    programArguments: ['/usr/bin/open', '-n', '-a', '/Applications/Wird.app'],
    scheduledAt: new Date(2026, 7, 9, 6, 5),
  })
  assert.match(plist, /<key>Label<\/key>\s*<string>com\.wird\.desktop\.session<\/string>/)
  assert.match(
    plist,
    /<string>\/usr\/bin\/open<\/string>\s*<string>-n<\/string>\s*<string>-a<\/string>\s*<string>\/Applications\/Wird\.app<\/string>/,
  )
  assert.match(plist, /<key>Month<\/key>\s*<integer>8<\/integer>/)
  assert.match(plist, /<key>Day<\/key>\s*<integer>9<\/integer>/)
  assert.match(plist, /<key>Hour<\/key>\s*<integer>6<\/integer>/)
  assert.match(plist, /<key>Minute<\/key>\s*<integer>5<\/integer>/)
  assert.match(plist, /<key>RunAtLoad<\/key>\s*<false\/>/)
})

test('paths containing XML metacharacters are escaped, not injected', () => {
  const plist = buildMacLaunchAgentPlist({
    label: 'com.wird.desktop.session',
    programArguments: ['/Users/a&b/<Wird>.app'],
    scheduledAt: new Date(2026, 0, 1, 0, 0),
  })
  assert.match(plist, /<string>\/Users\/a&amp;b\/&lt;Wird&gt;\.app<\/string>/)
  assert.doesNotMatch(plist, /<string>\/Users\/a&b/)
})

test('an unusable scheduled time is rejected instead of producing a broken plist', () => {
  assert.throws(
    () =>
      buildMacLaunchAgentPlist({
        label: 'com.wird.desktop.session',
        programArguments: ['/usr/bin/open'],
        scheduledAt: new Date(Number.NaN),
      }),
    /Invalid scheduled task time/,
  )
  assert.throws(
    () =>
      buildMacLaunchAgentPlist({
        label: 'com.wird.desktop.session',
        programArguments: [],
        scheduledAt: new Date(2026, 0, 1, 0, 0),
      }),
    /program argument/,
  )
})
