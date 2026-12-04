module.exports = {
  packagerConfig: {
    name: 'zine_ob',
    executableName: 'zine_ob',
    icon: './public/icon',
    asar: true,
    ignore: [
      /^\/node_modules($|\/)/,
      /^\/src($|\/)/,
      /^\/server($|\/)/,
      /^\/tools($|\/)/,
      /^\/vault($|\/)/,
      /^\/vaults($|\/)/,
      /^\/exports($|\/)/,
      /^\/out($|\/)/,
      /^\/\.git($|\/)/,
      /^\/\.gitignore$/,
      /^\/\.zine-vaults\.json$/,
      /^\/\.env/,
      /^\/forge\.config\.cjs$/,
      /^\/README\.md$/,
      /^\/tsconfig\.json$/,
      /^\/vite\.config\.ts$/,
      /^\/index\.html$/,
      /^\/metadata\.json$/,
      /^\/package-lock\.json$/,
    ],
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {},
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['darwin'],
    },
    {
      name: '@electron-forge/maker-deb',
      config: {},
    },
    {
      name: '@electron-forge/maker-rpm',
      config: {},
    },
  ],
};
