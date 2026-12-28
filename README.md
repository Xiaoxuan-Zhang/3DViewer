# 3DViewer · Shader Studio

A WebGL 2 viewer for editing fragment shaders and previewing OBJ models.

## Local development

Use a modern Node.js release with OpenSSL 3. Run `npm ci` and `npm start`.
Run `npm run build` for the static site in `deploy/`. Its relative URLs work
under the existing GitHub Pages path `/3DViewer/`. Serve it over HTTP so the
browser can fetch the bundled models.

## Controls

- Choose **2D** for fullscreen effects or **3D** for a model, ground and sky.
- Drag to orbit and scroll or pinch to zoom. With the canvas focused, use
  arrow keys to orbit, +/− to zoom and Home to reset.
- Select **OBJ** to replace the mesh. In **PBR**, choose a texture thumbnail
  to replace that map. The imported mesh inherits the selected material.
  **Emission** adds the map’s linear color before tone mapping, independently
  of direct light and ambient occlusion. **Clear emission** restores black.
  Files are local to the open page. Models without UVs sample one texel.
- Open **Shader editor** to edit the selected fragment shader. Changes compile
  automatically after a short pause. **Run** or Ctrl/Command + Enter compiles
  immediately. Errors leave the last successful program running. **Reset**
  restores the selected preset. Drafts use session storage when available.
- In 3D, **SimpleColor** shades the mesh and ground, **Sky** controls the
  background and **FinalPass** runs a postprocess over color and depth.
