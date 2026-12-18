import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { versionCode } from '../src/version.ts'

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8'))
const gradle = fs.readFileSync(new URL('android/app/build.gradle', root), 'utf8')

test('versionCode : croissant et supérieur à celui de l’APK de test (1)', () => {
  assert.equal(versionCode('1.0.0'), 10000)
  assert.equal(versionCode('1.2.3'), 10203)
  assert.ok(versionCode('1.0.1') > versionCode('1.0.0'))
  assert.ok(versionCode('1.1.0') > versionCode('1.0.99'))
  assert.ok(versionCode('2.0.0') > versionCode('1.99.99'))
  assert.ok(versionCode(pkg.version) > 1)
  assert.throws(() => versionCode('1.0'), /Version invalide/)
  assert.throws(() => versionCode('1.100.0'), /0 à 99/)
})

test('Gradle lit la version dans package.json et la même formule', () => {
  assert.match(gradle, /JsonSlurper\(\)\.parse\(file\('\.\.\/\.\.\/package\.json'\)\)\.version/)
  assert.match(gradle, /\* 10000 \+ \(versionParts\[1\] as int\) \* 100 \+ \(versionParts\[2\] as int\)/)
  assert.match(gradle, /versionCode appVersionCode/)
})

test('signature : aucune clé ni mot de passe dans le dépôt', () => {
  assert.match(gradle, /System\.getenv\('FL_KEYSTORE_PATH'\)/)
  assert.doesNotMatch(gradle, /storePassword ['"]/)
  const ignore = fs.readFileSync(new URL('.gitignore', root), 'utf8')
  assert.match(ignore, /\*\.jks/)
  assert.match(ignore, /\*\.keystore/)
})


test('le CHANGELOG décrit la version de package.json', () => {
  const changelog = fs.readFileSync(new URL('CHANGELOG.md', root), 'utf8')
  assert.match(changelog, new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')} `, 'm'))
})
