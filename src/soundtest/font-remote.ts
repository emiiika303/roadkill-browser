// 共有用に書き出すときだけ使う：文字（DotGothic16）を Google Fonts から読む（フォントのファイルを同梱しない）
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = 'https://fonts.googleapis.com/css2?family=DotGothic16&display=swap';
document.head.append(link);
export {};
