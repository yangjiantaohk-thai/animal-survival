export default {
  base: './',
  server: { port: 5199 },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/mqtt/') || id.includes('/node_modules/mqtt-packet/')) return 'network';
        },
      },
    },
  },
};
