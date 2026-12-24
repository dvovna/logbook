import { html } from 'src/web/pages/html';

describe('html', () => {
  it('escapes text and attributes', () => {
    expect(
      html`<a title="${'"onclick="x'}">${"<script>&'"}</a>`.toString(),
    ).toBe('<a title="&quot;onclick=&quot;x">&lt;script&gt;&amp;&#39;</a>');
  });

  it('takes html, lists of it and nothing', () => {
    const items = ['a', '<b>'].map((item) => html`<li>${item}</li>`);

    expect(
      html`<ul>
          ${items}
        </ul>
        ${null}${undefined}${false}${0}`
        .toString()
        .replace(/\s+/g, ''),
    ).toBe('<ul><li>a</li><li>&lt;b&gt;</li></ul>0');
  });
});
