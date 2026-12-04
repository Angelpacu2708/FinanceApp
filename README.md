# Mis gastos

App web instalable (PWA) para controlar los gastos del mes, basada en `Finanzas_personales.xlsx`.
Está en la carpeta `docs/` y no necesita compilación: son archivos HTML, CSS y JS.

## Probarla en el ordenador

```powershell
python -m http.server 8000 --directory docs
```

Abre http://localhost:8000. Tiene que servirse por un servidor: con doble clic sobre `index.html` no funciona.

## Instalarla en el iPhone

La app se publica con GitHub Pages desde la carpeta `docs/` de este repositorio:

- Repositorio: https://github.com/Angelpacu2708/FinanceApp
- Configuración: Settings → Pages → "Deploy from a branch" → rama `main`, carpeta `/docs`.
- Dirección: https://angelpacu2708.github.io/FinanceApp/ (con mayúsculas)

En el iPhone ábrela con **Safari** → botón Compartir → **Añadir a pantalla de inicio**.
Desde entonces se abre como una app, a pantalla completa y sin conexión.

> La app publicada no lleva datos tuyos: `docs/js/defaults.js` está a 0. Tus cifras del Excel están en
> `mis-datos-excel.json`, que `.gitignore` excluye junto con el Excel. Pásalo al iPhone y cárgalo en
> Ajustes → Importar copia de seguridad.

## Dónde se guardan los datos

En el propio iPhone (almacenamiento de la app). No hay servidor ni cuenta.
Usa **Ajustes → Exportar copia de seguridad** de vez en cuando y guarda el archivo en Archivos o iCloud.
Para pasar los datos a otro dispositivo, usa **Importar copia de seguridad**.

## Actualizar la app

Cambia los archivos de `docs/`, sube el número de `CACHE` en `docs/sw.js` (`mis-gastos-v2`, …) y haz commit y `git push`.
La app instalada recoge la nueva versión la próxima vez que la abras con conexión.
