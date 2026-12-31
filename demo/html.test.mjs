import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanHtml, stripDemo } from './html.mjs';

test('keeps allowed tags without attributes, and a link by its address', () => {
  const html = '<h2 style="color:#1a4f8b">Hi</h2><p><a href="https://x.example/?a=1&amp;b=%22">a &amp; b</a></p><table><tr><td style="border:1px">1</td></tr></table>';
  assert.equal(cleanHtml(html), '<h2>Hi</h2><p><a role="link" tabindex="0" data-url="https://x.example/?a=1&amp;b=%22">a &amp; b</a></p><table><tbody><tr><td>1</td></tr></tbody></table>');
});

test('drops images and counts them', () => {
  const found = { images: 0 };
  assert.equal(cleanHtml('<div><img src="https://x.example/a.png" alt="A">text</div>', 'mail', found), '<div>text</div>');
  assert.equal(found.images, 1);
});

test('leaves text without tags as it is', () => {
  assert.equal(cleanHtml('a &amp; b'), 'a &amp; b');
});

for (const html of [
  '<img/onerror=alert(1) src=x><script>alert(1)</script>',
  '<svg/onload=alert(1)>',
  '<scr<script></script>ipt>alert(1)</script>',
  '<p onclick="alert(1)">x</p>',
  '<p class="x">x</p>',
  '<base href="https://x.example/">',
  '<form action="https://x.example"><p>x</p></form>',
  '<meta http-equiv="refresh" content="0;url=https://x.example">',
  '<link rel="stylesheet" href="https://x.example/a.css">',
  '<math><mi>x</mi></math>',
  '<iframe src="https://x.example"></iframe>',
  '<style>p{}</style>',
]) {
  test(`refuses ${html}`, () => assert.throws(() => cleanHtml(html), /is not allowed/));
}

test('keeps no link target but a web page, encoded or not', () => {
  assert.equal(cleanHtml('<a href="jav&#x61;script:alert(1)">x</a><a href="data:text/html,x">y</a>'), '<a>x</a><a>y</a>');
});

test('keeps the looks of mail', () => {
  const looks = (html) => cleanHtml(html, 'mail', { images: 0, looks: true });
  assert.equal(looks('<h2 style="color:#1a4f8b;padding: 4px">Hi</h2>'), '<h2 style="color: #1a4f8b; padding: 4px">Hi</h2>');
  assert.equal(looks('<img src="https://x.example/a.png" alt="A &quot;b&quot;">'), '<img alt="A &quot;b&quot;">');
});

test('keeps only a picture that the mail itself carries', () => {
  const found = { images: 0, looks: true };
  assert.equal(cleanHtml('<img src="data:image/png;base64,iVBORw0K+/==" alt="A">', 'mail', found), '<img src="data:image/png;base64,iVBORw0K+/==" alt="A">');
  assert.equal(found.images, 0);
  for (const src of ['data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA&quot; onerror=&quot;x', 'data:text/html;base64,AAAA']) assert.equal(cleanHtml(`<img src="${src}">`, 'mail', found), '<img alt="">');
  assert.equal(found.images, 3);
});

for (const style of ['background:url(https://x.example/a.png)', 'color:expression(alert(1))', 'position:fixed', 'color:\\75rl(x)', 'color']) {
  test(`refuses the style ${style} in mail`, () => {
    assert.throws(() => cleanHtml(`<p style="${style}">x</p>`, 'mail', { images: 0, looks: true }), /is not allowed/);
  });
}

test('cleans HTML fields and leaves plain text as it is', () => {
  const demo = {
    password: 'secret',
    mail: {
      messages: [
        {
          subject: 'a < b',
          from: { name: 'Wang < 3' },
          plain: { zh: 'a < b', en: 'a <= b' },
          html: { zh: '<p>a</p><img src="https://x.example/a.png">', en: '<p>a &lt; b</p>' },
        },
        { plain: 'x' },
      ],
    },
  };
  assert.deepEqual(stripDemo(demo), {
    mail: {
      messages: [
        {
          subject: 'a < b',
          from: { name: 'Wang < 3' },
          plain: { zh: 'a < b', en: 'a <= b' },
          html: { zh: '<p>a</p><img alt="">', en: '<p>a &lt; b</p>' },
          remoteImages: true,
        },
        { plain: 'x' },
      ],
    },
  });
});

test('refuses a script in an HTML field', () => {
  assert.throws(() => stripDemo({ moodle: { courses: [{ summary: '<script>x</script>' }] } }), /moodle\.courses\[0\]\.summary: <script>/);
});

for (const plain of ['Wang <wang@example.com>', '</p>', '<!-- x -->', '<?xml?>']) {
  test(`refuses ${plain} in a field not listed as HTML`, () => {
    assert.throws(
      () => stripDemo({ mail: { messages: [{ plain: { zh: 'x', en: plain } }] } }),
      /mail\.messages\[0\]\.plain\.en looks like HTML: list mail\.messages\[\]\.plain in HTML_FIELDS or PLAIN_FIELDS/
    );
  });
}
