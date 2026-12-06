import { extractMentions } from './mentions.util';

describe('extractMentions', () => {
  it('extracts unique lowercase @usernames from content', () => {
    const text = 'Hey @Alice_Dev and @marcus_mod, please check @alice_dev!';
    expect(extractMentions(text)).toEqual(['alice_dev', 'marcus_mod']);
  });

  it('ignores email addresses', () => {
    const text = 'Contact admin@nexusforum.dev or ping @elena_admin';
    expect(extractMentions(text)).toEqual(['elena_admin']);
  });
});
