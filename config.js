/* Configure aqui os dados públicos do seu projeto Supabase.
 * É seguro colocar no navegador apenas a URL e a chave publishable/anon.
 * NUNCA coloque service_role, secret key ou senha neste arquivo.
 */
window.TWINE_MEDIA_CONFIG = {
  supabaseUrl: "COLE_A_URL_DO_PROJETO_SUPABASE",
  supabaseAnonKey: "COLE_A_CHAVE_PUBLICAVEL_DO_SUPABASE",
  bucket: "twine-media",
  table: "media_assets",
  maxFileSizeMB: 25,
  maxFilesPerUpload: 5
};
