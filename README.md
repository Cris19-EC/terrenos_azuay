# Terrenos Azuay

Aplicación en español para explorar, comparar y evaluar registros de terrenos. Usa React, TypeScript, Vite, D3 y read-excel-file. El análisis y la carga de Excel se ejecutan en el navegador.

## Abrir en VS Code

1. Si recibiste el ZIP, descomprímelo en una carpeta. En VS Code elige **Archivo → Abrir carpeta** y selecciona la que contiene este README y el archivo package.json.
2. Instala [Node.js LTS](https://nodejs.org/) si te hace falta. Este proyecto requiere Node.js 22.12 o posterior. La instalación incluye npm.
3. Abre **Terminal → Nueva terminal** en VS Code y ejecuta:

       npm ci
       npm run dev

4. Abre la dirección que aparece en la terminal (normalmente http://127.0.0.1:5173/). Para detener el servidor, usa Ctrl+C en esa terminal.

El proyecto ya trae una copia de análisis de los 195 registros del Excel y los polígonos del mapa. El mapa no requiere clave de API ni cargar teselas de otro sitio. La visualización de un anuncio externo sí requiere acceder a su sitio web.

Para comprobar el proyecto y generar la versión de publicación:

    npm run build
    npm run preview

El resultado de la compilación está en la carpeta dist. Abre la URL de preview para revisarlo desde un servidor HTTP.

## Cargar o reemplazar el Excel

- En la app pulsa **Cargar Excel**, selecciona un archivo .xlsx y espera el mensaje de validación. Debe contener la hoja **Datos_Limpios** y sus encabezados en la primera fila. Se admite cualquier orden de las 11 columnas. Usa celdas numéricas para Metraje, Valor y Valor por m2 para evitar ambigüedades con los separadores.
- La carga actualiza la sesión del navegador. Pulsa **Restaurar base original** para volver a la precargada. Los favoritos se guardan localmente y se asocian con el contenido de cada base.
- Para cambiar la base precargada del proyecto, usa Python 3 y ejecuta el comando de abajo. Este script espera las 11 columnas en el mismo orden del Excel original. Genera public/data/terrenos.json con la columna Nombre vacía. Después, vuelve a ejecutar la compilación.

      python scripts/preparar_base.py "ruta/al/nuevo.xlsx"

La carga conserva las columnas **ID, Nombre, Metraje, Valor, Rural - Urbano, Alcantarillado, Servicios Basicos, Plano - Irregular, Parroquia, Valor por m2 y URL**. Nombre queda para uso interno en la importación de un archivo local. La copia precargada, la pantalla y los CSV omiten los nombres de quienes recopilaron los datos.

## Dónde editar

| Archivo o carpeta | Qué puedes cambiar |
| --- | --- |
| src/config.ts | Textos principales, colores por parroquia, perfiles y pesos, regla de atípicos y rangos de precios. |
| src/styles.css | Paleta de la interfaz, tarjetas, tamaños, distribución y reglas móviles. |
| src/components/ParishMap.tsx | Vistas del mapa, etiquetas, leyenda y controles. |
| src/components/Charts.tsx | Preguntas, escalas y tablas que acompañan a cada gráfico. |
| src/components/StatisticalAnalysis.tsx | Selectores para Pearson y regresión, resultados y explicación del modelo. |
| src/components/RegressionCharts.tsx | Recta de ajuste, comparación con la media, curvas y superficie de error. |
| src/analysis/regressionFields.ts | Campos disponibles, mínimo de registros y límites del cálculo. |
| src/analysis/regression.ts | Pearson, ajuste por mínimos cuadrados y cálculo del error. |
| src/components/Recommendations.tsx | Panel de requisitos, explicación y presentación de recomendaciones. |
| src/analysis/ | Filtros, estadísticas y puntuación. |
| src/data/ | Lectura, validación de archivos Excel y exportación a CSV. |
| public/data/ | Base de análisis precargada y geometrías del mapa. |

## Criterios de análisis

- Cada fila válida cuenta como un **registro**. Una fila sin ID o parroquia, con precio o área no numérica, o con valores no positivos se conserva en la importación, se enumera en la auditoría y queda fuera del análisis. Los ID repetidos y las URL coincidentes se señalan sin deduplicar. Para comparar URL se quitan parámetros habituales de seguimiento y se preservan los demás parámetros.
- El precio unitario usado en los análisis es **Valor / Metraje**. Se conserva también el valor reportado. La auditoría marca discrepancias que superan el mayor de USD 0,02/m² y el 1 % del valor calculado.
- Las medianas y cuartiles se calculan por interpolación lineal de las observaciones ordenadas. Los gráficos y tablas usan los registros filtrados. Los atípicos se marcan con la regla **1,5 × RIC** por parroquia y zona declarada, usando la base completa. Se exige un mínimo de 8 registros por grupo y un RIC positivo. Esto permite mantener la misma marca al ajustar un filtro.
- Se usan los filtros generales y luego los requisitos obligatorios. El ranking pondera precio total, USD/m², superficie, servicios, alcantarillado y topografía. Para las variables numéricas se acota la escala entre los percentiles 10 y 90 de los candidatos. Los precios bajos y las superficies grandes reciben más puntos. Si ambos extremos coinciden, ese criterio recibe la mitad de sus puntos. Una característica afirmativa recibe el peso completo y una negativa o desconocida, cero. El orden desempata por precio, precio por m², mayor superficie, ID y fila.
- Los cambios de puesto se comparan con el perfil Equilibrado sobre exactamente los mismos candidatos. La tabla de eficiencia compara en la misma zona declarada y excluye un registro cuando otro es estrictamente más barato y más grande.
- Los porcentajes de características se calculan sobre todas las filas filtradas del grupo. Una característica desconocida no cuenta como afirmativa y queda distinguida en el detalle. Los datos corresponden a anuncios de la base. El precio actual, la disponibilidad y la representatividad del mercado no están acreditados.

## Análisis estadístico

1. Abre la pestaña **Análisis estadístico**. Los filtros se comparten con **Explorador**. En la parte inferior están los gráficos descriptivos originales.
2. En **Correlación de Pearson** selecciona dos variables numéricas. El signo de r indica la dirección y su valor absoluto indica la intensidad lineal. Los selectores numéricos excluyen ID por ser un identificador.
3. En **Regresión lineal** selecciona una variable objetivo y marca una o más explicativas. Puedes incluir medidas y categorías. Cada categoría aporta indicadores frente a la primera categoría por orden de nombre entre las filas completas.
4. Elige un coeficiente para ver su efecto y sus curvas. La recta usa los otros términos en sus medias. La gráfica de observados frente a estimados muestra la diagonal de coincidencia exacta y la media observada. Los deslizadores mueven los coeficientes en las curvas y la superficie, con lectura de J y tabla de valores.

Pearson usa los pares completos. El modelo usa las filas completas para todas sus variables. Se excluyen en cada cálculo los valores ausentes o inválidos que afecten a esas variables. Las tarjetas indican cuántos registros entraron y cuántos se excluyeron. Se requieren al menos ocho registros completos. El modelo necesita además dos grados de libertad residuales y columnas que distingan el efecto de cada explicativa. Se detiene el ajuste si falla una de estas comprobaciones.

El modelo tiene intercepto y se ajusta por mínimos cuadrados. Se calcula **R² = 1 − SSE/SST**, con SST respecto de la media observada. En la regresión simple con los mismos registros y variables, **R² = r²**. El **R² ajustado** puede ser negativo y debe compararse con la misma variable objetivo y las mismas filas. Las gráficas de los apuntes usan **J = SSE/(2n)** y expresan el error en unidades del objetivo al cuadrado. Para graficar dos coeficientes en un modelo con más términos, se mantienen los demás en sus valores estimados.

El precio por m² calculado depende del precio total y de la superficie. Cuando se seleccionan juntos, la interfaz señala esa relación matemática. Los resultados describen los anuncios filtrados. Una interpretación causal o predictiva requiere un diseño de estudio y datos de validación.

Para ampliar el método, consulta las lecciones de Penn State. [Pearson en regresión simple](https://online.stat.psu.edu/stat462/node/96/) · [Coeficientes de determinación en regresión múltiple](https://online.stat.psu.edu/stat462/node/131/).

## Paleta de la interfaz

La paleta se inspira en el azul oscuro y los acentos rojos de la Universidad de Cuenca. Usa azul marino `#102B4E`, azul de acción `#214D81`, rojo `#A5283E`, blanco y gris azulado `#F3F6FA`. Ajusta los colores en `src/styles.css`. [Lineamientos de marca de la Universidad de Cuenca](https://www.ucuenca.edu.ec/wp-content/uploads/2025/07/Resolucion-No.-UC-R-033-2023.pdf#page=5) · [Ejemplo institucional con acento rojo](https://www.ucuenca.edu.ec/wp-content/uploads/2025/05/Manual_para_evaluacion_al_desempeno_del_persona_academico.pdf#page=1).

## Cartografía

| Cobertura | Fuente, fecha y escala |
| --- | --- |
| Tarqui, Ricaurte, San Joaquín, El Batán, El Valle, Turi y contexto de Cuenca | [GAD Provincial del Azuay, capa de parroquias urbanas y rurales](https://www.arcgis.com/home/item.html?id=3ca2e6a8fd434013b258b41b0bdc00b2), publicada el 7 de octubre de 2026 y actualizada el 13 de octubre de 2026. El servicio registra escalas de visualización entre 1:2.591.026 y 1:5.863. La escala de compilación no consta en la ficha. Para comprobar la delimitación urbana se consultó el [PDOT de Cuenca, mapa 3](https://www.cuenca.gob.ec/sites/default/files/planificacion/nov2025/ANEXO_2.1_FASE_PREPARATORIA-DIAGNOSTICO_PDOT_2023-2027.pdf#page=51), enero de 2024, escala 1:10.000. |
| Parroquia Santa Isabel y parroquias vecinas | [CONALI, publicación de la Empresa Eléctrica Quito, capa 24](https://geoportal.eeq.com.ec/arcgis/rest/services/WEBGIS/Visor_cartografia/MapServer/24), DPA parroquial de 2023. Santa Isabel tiene el código 010850 y pertenece al cantón Santa Isabel. El servicio indica visualización entre 1:199.000 y 1:4.001. La escala de compilación no consta en la ficha. |
| Contorno provincial de Azuay | [CONALI / Empresa Eléctrica Quito, capa 31](https://geoportal.eeq.com.ec/arcgis/rest/services/WEBGIS/Visor_cartografia/MapServer/31), DPA provincial de 2019, código 01. Escala de visualización desde 1:2.000.000. |

Consulta realizada el 3 de diciembre de 2026. Fuente y atribución se muestran también en el mapa. Las geometrías están en WGS 84 (longitud, latitud), simplificadas para la pantalla. Son referencias geográficas. El archivo **no trae latitud, longitud, dirección verificable ni geometría predial de cada registro**. Para agregar pines se requerirían esas coordenadas, verificadas contra el anuncio o una fuente predial autorizada. La clasificación Rural/Urbano identifica el dato del registro y puede diferir de la clasificación administrativa de la parroquia.

Si se importa una parroquia nueva sin polígono en la capa local, seguirá en los filtros, estadísticas, catálogo y recomendaciones. El mapa avisa que falta su geometría. Para regenerar la copia del mapa se usa scripts/preparar_mapa.py con las tres descargas GeoJSON: capa 0 de Cuenca, capa 24 filtrada por DPA_CANTON = '0108' y capa 31 filtrada por DPA_PROVIN = '01'. Solicita outSR=4326.

## Actualizar el repositorio en GitHub Pages

Esta versión se puede aplicar al repositorio existente. El sitio compilado va en `docs/` y Pages lo toma de `main` → `/docs`. El código fuente se edita en `src/`. [Repositorio terrenos_azuay](https://github.com/Cris19-EC/terrenos_azuay) · [Terrenos Azuay en GitHub Pages](https://cris19-ec.github.io/terrenos_azuay/).

1. Si recibiste el ZIP de actualización, descomprímelo y copia su contenido a la raíz de tu copia local del repositorio, conservando archivos y subcarpetas existentes.
2. En VS Code abre **Control de código fuente**, revisa los cambios y crea un commit nuevo. Después pulsa **Sincronizar cambios** para enviarlo al remoto existente. Para subir desde GitHub, arrastra el contenido descomprimido a **Add file → Upload files** en la raíz del repositorio y elige **Commit changes**.
3. Abre **Settings → Pages → Visit site** cuando termine la publicación.

Si haces cambios más adelante, ejecuta `npm run build` y copia el contenido de `dist/` dentro de `docs/`. Conserva `docs/.nojekyll`. La base relativa de Vite permite servir el sitio desde el subdirectorio del repositorio.
