function viteImportMetaEnvPlugin({ types: t }) {
  return {
    visitor: {
      MemberExpression(path) {
        if (
          path.get('object').isMetaProperty() &&
          path.get('property').isIdentifier({ name: 'env' })
        ) {
          path.replaceWith(
            t.objectExpression([
              t.objectProperty(t.identifier('DEV'), t.booleanLiteral(false)),
              t.objectProperty(t.identifier('PROD'), t.booleanLiteral(false)),
              t.objectProperty(t.identifier('MODE'), t.stringLiteral('test')),
            ])
          );
        }
      },
    },
  };
}

module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
  plugins: [viteImportMetaEnvPlugin],
};
