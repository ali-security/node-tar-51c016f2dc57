process.env.TESTING_TAR_FAKE_PLATFORM = 'win32'
const t = require('tap')
const normalize = require('../lib/normalize-unicode.js')
const stripSlash = require('../lib/strip-trailing-slashes.js')
const normPath = require('../lib/normalize-windows-path.js')

// café
const cafe1 = Buffer.from([0x63, 0x61, 0x66, 0xc3, 0xa9]).toString()

// cafe with a `
const cafe2 = Buffer.from([0x63, 0x61, 0x66, 0x65, 0xcc, 0x81]).toString()

t.equal(normalize(cafe1), normalize(cafe2), 'matching unicodes')
t.equal(normalize(cafe1), normalize(cafe2), 'cached')
t.equal(normalize('foo'), 'FOO', 'non-unicode string')

t.test('normalize with strip slashes', t => {
  const paths = [
    '\\a\\b\\c\\d\\',
    '﹨aaaa﹨dddd﹨',
    '＼bbb＼eee＼',
    '＼＼＼＼＼eee＼＼＼＼＼＼',
    '¼foo.txt',
    '1/4foo.txt',
  ]

  t.plan(paths.length)

  for (const path of paths) {
    t.test(JSON.stringify(path), t => {
      const a = normalize(stripSlash(normPath(path)))
      const b = stripSlash(normPath(normalize(path)))
      t.matchSnapshot(a, 'normalized')
      t.equal(a, b, 'order should not matter')
      t.end()
    })
  }
  t.end()
})

// A long path is not kept in the cache. GHSA-7c32-79xj-j3jp.
t.test('a long string', t => {
  const long1 = (cafe1 + '/').repeat(100)
  const long2 = (cafe2 + '/').repeat(100)
  t.equal(normalize(long1), normalize(long2), 'matching unicodes')
  t.equal(normalize(long1), 'CAFE\u0301/'.repeat(100), 'normalized')
  t.end()
})

t.test('a long string is not kept in the cache', t => {
  // load a fresh copy of the module, and get a hold of its cache
  // through the hasOwnProperty that it uses to look in the cache.
  const { hasOwnProperty } = Object.prototype
  let cache = null
  let armed = false
  Object.prototype.hasOwnProperty = function (key) {
    if (armed) {
      armed = false
      cache = this
    }
    return hasOwnProperty.call(this, key)
  }
  let fresh
  try {
    fresh = t.mock('../lib/normalize-unicode.js', {})
  } finally {
    Object.prototype.hasOwnProperty = hasOwnProperty
  }
  // the first look in the cache is for this string
  armed = true
  const foo = fresh('foo')
  armed = false
  t.equal(foo, 'FOO')
  t.not(cache, null, 'got the cache')
  t.equal(cache.foo, 'FOO', 'short string cached')

  const atLimit = 'x'.repeat(256)
  t.equal(fresh(atLimit), 'X'.repeat(256))
  t.equal(hasOwnProperty.call(cache, atLimit), true, '256 chars cached')

  const long = (cafe1 + '/').repeat(100)
  t.equal(fresh(long), 'CAFE\u0301/'.repeat(100))
  t.equal(hasOwnProperty.call(cache, long), false, 'long string not cached')
  // many long names do not grow the cache
  for (let i = 0; i < 100; i++) {
    fresh(`${i}`.padEnd(1024, 'x'))
  }
  t.same(Object.keys(cache).sort(), [atLimit, 'foo'].sort(), 'only short strings cached')
  t.end()
})
