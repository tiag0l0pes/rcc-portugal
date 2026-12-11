/* Exemplo de configuração Google Drive.
   1. Copia para drive-config.js (ou edita drive-config.js directamente).
   2. Em Google Cloud Console:
      - Activa a Google Drive API
      - Cria OAuth client "Web application"
      - Authorized JavaScript origins: https://<user>.github.io
        (GIS Token Client; não uses client_secret no frontend)
   3. Cola o Client ID abaixo.
   Em consent Testing, adiciona o teu email em Test users. */
window.CIFRAS_DRIVE_CONFIG = {
  CLIENT_ID: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',
  FOLDER_ID: 'YOUR_DRIVE_FOLDER_ID'
};
