// Gera o HTML autocontido. Não requer npm, rede nem ferramentas externas.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const replace = (str, marker, value) => {
  if (!str.includes(marker) || str.indexOf(marker) !== str.lastIndexOf(marker))
    throw new Error('Marcador ausente ou duplicado: ' + marker);
  return str.replace(marker, () => value);
};
let html = read('src/template.html');
html = replace(html, '<!-- STYLES -->', read('src/styles.css'));
const licenses = '\n<!-- Third-party licenses\n' +
  read('vendor/LICENSES.txt').replaceAll('-->', '-- >') + '\n-->\n';
html = replace(html, '<!-- LIBRARY_BUNDLE -->',
  licenses + '<script>\n' + read('vendor/pdf-lib.bundle.js') + '\n</script>');
html = replace(html, '<!-- APPLICATION_SCRIPT -->',
  '<script>\n' + read('src/app.js') + '\n</script>');
const output = path.join(root, 'index.html');
if (process.argv.includes('--check')) {
  if (read('index.html') !== html) {
    console.error('index.html está desatualizado. Execute node scripts/build.cjs.');
    process.exitCode = 1;
  } else console.log('index.html corresponde aos arquivos-fonte.');
} else {
  fs.writeFileSync(output, html);
  console.log('Gerado:', output);
}
