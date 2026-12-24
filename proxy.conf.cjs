const target = process.env.API_TARGET || 'http://127.0.0.1:5212';

module.exports = {
  '/api': {
    target,
    secure: false,
    changeOrigin: true,
  },
  '/health': {
    target,
    secure: false,
    changeOrigin: true,
  },
};
