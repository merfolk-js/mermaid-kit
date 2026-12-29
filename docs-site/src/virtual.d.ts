/** Starlight's config, as Starlight resolved it. It publishes no types for the module. */
declare module 'virtual:starlight/user-config' {
  const config: import('@astrojs/starlight/types').StarlightConfig;
  export default config;
}
