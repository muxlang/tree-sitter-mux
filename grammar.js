const syntax = require('./syntax-matrix.json');

const choice_of = values => choice(...values);
const token_of = values => (
  values.length === 1
    ? token(prec(1, values[0]))
    : token(prec(1, choice(...values)))
);
const regex_of = pattern => new RegExp(pattern);

module.exports = grammar({
  name: 'mux',

  conflicts: $ => [
    [$.primary_expression, $.type_path],
    [$.source_file, $.expression_statement],
    [$.block, $.expression_statement],
    [$.block, $.expression_statement, $.collection_elements],
    [$.expression_statement],
    [$.identifier_pattern, $.enum_variant_pattern],
    [$.if_statement, $.guard_clause],
    [$.match_arm, $.statement],
    [$.primary_expression, $.call_target],
    [$.primary_expression, $.call_target, $.type_path],
    [$.call_target, $.type_path],
    [$.primary_expression, $.member_object],
    [$.primary_expression, $.member_object, $.type_path],
    [$.member_object, $.type_path],
    [$.member_object, $.reference_type],
    [$.type_arg, $.type_path],
    [$.postfix_expression, $.member_object],
    [$.postfix_expression, $.call_target],
  ],

  rules: {
    source_file: $ => repeat(choice(
      $.declaration,
      $.statement,
      $.expression,
      $.line_comment,
      $.block_comment
    )),

    declaration: $ => choice(
      $.function_declaration,
      $.interface_method_declaration,
      $.auto_declaration,
      $.typed_declaration,
      $.const_declaration,
      $.import_statement,
      $.class_declaration,
      $.interface_declaration,
      $.enum_declaration,
    ),

    statement: $ => choice(
      $.if_statement,
      $.while_statement,
      $.for_statement,
      $.match_statement,
      $.return_statement,
      $.break_statement,
      $.continue_statement,
      $.block,
      $.expression_statement,
    ),

    // Outranks set_literal so a bare `{...}` in statement position stays a block.
    // In expression position a block is not legal, so the literal wins there.
    block: $ => prec(1, seq(
      '{',
      repeat(choice(
        $.declaration,
        $.statement,
        $.expression,
        $.line_comment,
        $.block_comment
      )),
      '}'
    )),

    function_declaration: $ => prec.right(seq(
      optional('common'),
      'func',
      field('name', $.identifier),
      optional($.type_params),
      '(',
      optional($.param_list),
      ')',
      optional($.where_clause),
      'returns',
      field('return_type', $.type_name),
      $.block
    )),

    interface_method_declaration: $ => prec.right(seq(
      optional('common'),
      'func',
      field('name', $.identifier),
      optional($.type_params),
      '(',
      optional($.param_list),
      ')',
      optional($.where_clause),
      'returns',
      field('return_type', $.type_name)
    )),

    lambda_expression: $ => prec.right(seq(
      'func',
      '(',
      optional($.param_list),
      ')',
      optional($.where_clause),
      'returns',
      field('return_type', $.type_name),
      $.block
    )),

    auto_declaration: $ => seq(
      'auto',
      field('name', $.identifier),
      '=',
      field('value', $.expression)
    ),

    // The initializer is optional: `TcpListener listener` declares without
    // assigning, so a value whose type has no natural zero can be bound inside
    // a `match` arm and used after it. The compiler's definite-assignment
    // analysis is what rejects a read before the write; the grammar only has to
    // admit the form.
    // A generic declaration shares its `name<type>` prefix with a comparison.
    // Prefer the declaration once the following variable name makes it complete.
    // Without the dynamic preference, editor recovery can highlight the prefix
    // as arithmetic instead of a type.
    typed_declaration: $ => prec.dynamic(1, seq(
      field('type', $.type_name),
      field('name', $.identifier),
      optional(seq('=', field('value', $.expression)))
    )),

    const_declaration: $ => seq(
      'const',
      field('type', $.type_name),
      field('name', $.identifier),
      '=',
      field('value', $.expression)
    ),

    import_statement: $ => seq(
      'import',
      field('module', $.module_path),
      optional($.import_alias)
    ),

    import_alias: $ => seq(
      'as',
      choice($.identifier, $.underscore)
    ),

    class_declaration: $ => seq(
      'class',
      field('name', $.identifier),
      optional($.type_params),
      optional($.trait_clause),
      $.class_body,
      optional($.where_clause)
    ),

    interface_declaration: $ => seq(
      'interface',
      field('name', $.identifier),
      optional($.type_params),
      $.interface_body
    ),

    enum_declaration: $ => seq(
      'enum',
      field('name', $.identifier),
      optional($.type_params),
      $.enum_body
    ),

    trait_clause: $ => seq(
      'is',
      $.type_path,
      repeat(seq(',', $.type_path))
    ),

    class_body: $ => seq('{', repeat(choice($.field_declaration, $.function_declaration, $.statement, $.line_comment, $.block_comment)), '}'),
    interface_body: $ => seq('{', repeat(choice($.field_declaration, $.interface_method_declaration, $.line_comment, $.block_comment)), '}'),
    enum_body: $ => seq(
      '{',
      optional(seq(
        $.enum_variant,
        repeat(seq(',', $.enum_variant)),
        optional(',')
      )),
      repeat(choice($.line_comment, $.block_comment)),
      '}'
    ),

    field_declaration: $ => seq(
      optional('const'),
      field('type', $.type_name),
      field('name', $.identifier),
      optional(seq('=', $.expression)),
      optional($.where_clause)
    ),

    param_list: $ => seq(
      $.parameter,
      repeat(seq(',', $.parameter))
    ),

    parameter: $ => seq(
      field('type', $.type_name),
      field('name', choice($.identifier, $.underscore)),
      optional(seq('=', field('default', $.expression)))
    ),

    enum_variant: $ => seq(
      field('name', $.identifier),
      optional(seq('(', optional($.enum_payload), ')')),
      optional($.where_clause)
    ),

    enum_payload: $ => seq(
      $.enum_payload_field,
      repeat(seq(',', $.enum_payload_field))
    ),

    // Payload fields may be named (Code(int value)) or bare types (Code(int)).
    enum_payload_field: $ => seq(
      field('type', $.type_name),
      optional(field('name', $.identifier))
    ),

    where_clause: $ => seq(
      'where',
      '{',
      optional(seq(
        $.expression,
        repeat(seq(',', $.expression)),
        optional(',')
      )),
      '}'
    ),

    if_statement: $ => seq(
      'if',
      field('condition', $.expression),
      $.block,
      optional($.else_clause)
    ),

    else_clause: $ => seq(
      'else',
      choice($.if_statement, $.block)
    ),

    while_statement: $ => seq(
      'while',
      field('condition', $.expression),
      $.block
    ),

    for_statement: $ => seq(
      'for',
      optional($.type_name),
      field('name', $.identifier),
      'in',
      field('iter', $.expression),
      $.block
    ),

    match_statement: $ => seq(
      'match',
      field('value', $.expression),
      '{',
      repeat($.match_arm),
      '}'
    ),

    match_arm: $ => seq(
      field('pattern', $.pattern),
      optional($.guard_clause),
      choice($.block, $.statement, $.expression_statement)
    ),

    guard_clause: $ => seq(
      'if',
      field('condition', $.expression)
    ),

    return_statement: $ => prec.right(seq(
      'return',
      optional(field('value', $.expression))
    )),

    break_statement: _ => 'break',
    continue_statement: _ => 'continue',
    expression_statement: $ => $.expression,

    expression: $ => choice(
      $.assignment_expression,
      $.logic_or_expression,
    ),

    assignment_expression: $ => prec.right(seq(
      field('left', $.logic_or_expression),
      field('operator', choice_of(syntax.operators.assignment.map(op => op.symbol))),
      field('right', $.expression)
    )),

    logic_or_expression: $ => prec.left(seq(
      $.logic_and_expression,
      repeat(seq(syntax.operators.logical.find(op => op.symbol === '||').symbol, $.logic_and_expression))
    )),

    logic_and_expression: $ => prec.left(seq(
      $.equality_expression,
      repeat(seq(syntax.operators.logical.find(op => op.symbol === '&&').symbol, $.equality_expression))
    )),

    equality_expression: $ => prec.left(seq(
      $.comparison_expression,
      repeat(seq(choice_of(syntax.operators.comparison.filter(op => op.symbol === '==' || op.symbol === '!=').map(op => op.symbol)), $.comparison_expression))
    )),

    // Relational comparisons return bool, which cannot be compared again.
    // Membership can consume bool, so it may follow a comparison or another
    // membership test. Limiting `<` recovery also keeps malformed generic-looking
    // input from producing a long chain of speculative comparison parses.
    comparison_expression: $ => prec.left(seq(
      $.sum_expression,
      optional(seq(
        choice_of(syntax.operators.comparison
          .filter(op => op.symbol !== '==' && op.symbol !== '!=')
          .map(op => op.symbol)),
        $.sum_expression
      )),
      repeat(seq('in', $.sum_expression))
    )),

    sum_expression: $ => prec.left(seq(
      $.product_expression,
      repeat(seq(choice_of(syntax.operators.arithmetic.filter(op => op.symbol === '+' || op.symbol === '-').map(op => op.symbol)), $.product_expression))
    )),

    product_expression: $ => prec.left(seq(
      $.power_expression,
      repeat(seq(choice_of(syntax.operators.arithmetic.filter(op => op.symbol === '*' || op.symbol === '/' || op.symbol === '%').map(op => op.symbol)), $.power_expression))
    )),

    power_expression: $ => prec.right(choice(
      seq($.unary_expression, syntax.operators.arithmetic.find(op => op.symbol === '**').symbol, $.power_expression),
      $.unary_expression
    )),

    unary_expression: $ => prec.right(choice(
      seq(choice_of([
        'use',
        syntax.operators.logical.find(op => op.symbol === '!').symbol,
        syntax.operators.arithmetic.find(op => op.symbol === '-').symbol,
        syntax.operators.other.find(op => op.symbol === '&').symbol,
        syntax.operators.arithmetic.find(op => op.symbol === '*').symbol,
        syntax.operators.arithmetic.find(op => op.symbol === '++').symbol,
        syntax.operators.arithmetic.find(op => op.symbol === '--').symbol,
      ]), $.unary_expression),
      $.postfix_expression
    )),

    postfix_expression: $ => choice(
      $.call_expression,
      $.field_access,
      $.index_access,
      $.primary_expression
    ),

    call_expression: $ => prec.left(seq(
      field('function', $.call_target),
      optional($.type_args),
      '(',
      optional($.argument_list),
      ')'
    )),

    field_access: $ => prec.left(seq(
      field('object', $.member_object),
      '.',
      field('field', $.identifier)
    )),

    index_access: $ => prec.left(seq(
      field('object', $.member_object),
      '[',
      choice(
        field('index', $.expression),
        field('slice', $.slice_bounds)
      ),
      ']'
    )),

    // Python-style half-open slicing, on lists and on strings alike: `xs[1:3]`
    // takes positions 1 and 2. Either bound may be omitted - `xs[:3]`, `xs[1:]`,
    // `xs[:]` - and a negative bound counts from the end. The colon is what
    // distinguishes a slice from an index, so an omitted bound cannot be left
    // out of the rule the way an optional field usually would be.
    slice_bounds: $ => seq(
      optional(field('start', $.expression)),
      ':',
      optional(field('end', $.expression))
    ),

    primary_expression: $ => choice(
      $.literal,
      $.keyword_constant,
      $.identifier,
      $.underscore,
      $.grouped_expression,
      $.tuple_literal,
      $.list_literal,
      $.set_literal,
      $.map_literal,
      $.lambda_expression
    ),

    call_target: $ => choice(
      $.identifier,
      $.grouped_expression,
      $.field_access,
      $.index_access,
      $.call_expression,
      $.lambda_expression
    ),

    member_object: $ => choice(
      $.identifier,
      $.grouped_expression,
      $.call_expression,
      $.field_access,
      $.index_access,
      $.list_literal,
      $.set_literal,
      $.map_literal,
      $.tuple_literal,
      $.literal,
      $.keyword_constant,
      $.type_name
    ),

    grouped_expression: $ => seq('(', $.expression, ')'),

    list_literal: $ => seq('[', optional($.collection_elements), ']'),

    // Collection literals take a trailing comma; call arguments do not, so this
    // is deliberately not shared with argument_list.
    collection_elements: $ => seq(
      $.expression,
      repeat(seq(',', $.expression)),
      optional(',')
    ),

    tuple_literal: $ => seq(
      '(',
      $.expression,
      ',',
      optional($.collection_elements),
      ')'
    ),

    // `{}` is the empty set and `{:}` the empty map; a non-empty literal is told
    // apart by whether the first element is followed by `:`.
    set_literal: $ => seq('{', optional($.collection_elements), '}'),

    map_literal: $ => seq(
      '{',
      choice(
        ':',
        seq(
          $.map_entry,
          repeat(seq(',', $.map_entry)),
          optional(',')
        )
      ),
      '}'
    ),

    map_entry: $ => seq(
      field('key', $.expression),
      ':',
      field('value', $.expression)
    ),

    argument_list: $ => seq(
      $.expression,
      repeat(seq(',', $.expression))
    ),

    type_name: $ => choice(
      $.reference_type,
      $.function_type,
      $.type_path
    ),

    type_params: $ => seq(
      '<',
      optional($.type_param_list),
      '>'
    ),

    type_param_list: $ => seq(
      $.type_param,
      repeat(seq(',', $.type_param))
    ),

    type_param: $ => seq(
      $.identifier,
      optional($.type_bound_clause)
    ),

    type_bound_clause: $ => seq(
      'is',
      $.type_path,
      repeat(seq('&', $.type_path))
    ),

    type_args: $ => seq(
      '<',
      optional($.type_arg_list),
      '>'
    ),

    type_arg_list: $ => seq(
      $.type_arg,
      repeat(seq(',', $.type_arg))
    ),

    type_arg: $ => choice(
      $.type_name,
      $.identifier
    ),

    type_list: $ => seq(
      $.type_name,
      repeat(seq(',', $.type_name))
    ),

    reference_type: $ => prec.right(seq('&', $.type_name)),

    function_type: $ => seq(
      'func',
      '(',
      optional($.type_list),
      ')',
      'returns',
      $.type_name
    ),

    type_path: $ => prec.left(seq(
      $.identifier,
      repeat(seq('.', $.identifier)),
      optional($.type_args)
    )),

    pattern: $ => choice(
      $.wildcard_pattern,
      $.literal_pattern,
      $.enum_variant_pattern,
      $.list_pattern,
      $.identifier_pattern
    ),

    wildcard_pattern: $ => $.underscore,

    literal_pattern: $ => choice($.boolean, $.keyword_constant, $.char_literal, $.string_literal, $.int_literal, $.float_literal),

    identifier_pattern: $ => $.identifier,

    enum_variant_pattern: $ => seq(
      field('name', $.identifier),
      optional(seq('(', optional($.pattern_list), ')'))
    ),

    // A rest element is comma-separated like any other: `[first, ..rest]`.
    // `[first ..rest]` is not valid Mux. Position of the rest element is left to
    // the compiler rather than encoded here, which keeps this conflict-free.
    list_pattern: $ => seq(
      '[',
      optional(seq(
        $.list_pattern_element,
        repeat(seq(',', $.list_pattern_element))
      )),
      ']'
    ),

    list_pattern_element: $ => choice($.pattern, $.rest_pattern),

    rest_pattern: $ => seq('..', optional($.pattern)),

    pattern_list: $ => seq(
      $.pattern,
      repeat(seq(',', $.pattern))
    ),

    module_path: $ => seq(
      $.identifier,
      repeat(seq('.', $.identifier)),
      optional($.import_wildcard)
    ),

    import_wildcard: _ => seq('.', '*'),

    literal: $ => choice(
      $.int_literal,
      $.float_literal,
      $.boolean,
      $.char_literal,
      $.string_literal,
      $.bytes_literal,
      $.triple_string_literal
    ),

    line_comment: _ => token(prec(1, regex_of(syntax.comments.line.pattern))),
    block_comment: _ => token(prec(1, regex_of(syntax.comments.block.pattern))),

    keyword_constant: _ => token_of(syntax.keywords.constant),

    boolean: _ => token_of(syntax.keywords.boolean_literals),

    int_literal: _ => token(prec(1, regex_of(syntax.literals.integer.pattern))),
    float_literal: _ => token(prec(1, regex_of(syntax.literals.float.pattern))),

    char_literal: _ => token(regex_of(syntax.literals.char.pattern)),
    string_literal: _ => token(regex_of(syntax.literals.string.single_line.pattern)),
    // Tree-sitter's regex engine does not support assertions. The lexer starts
    // each token at the first character, so the identifier token already
    // prevents a byte literal from beginning inside an identifier.
    bytes_literal: _ => token(
      prec(1, regex_of(syntax.literals.bytes.pattern.replace(/^\\b/, ''))),
    ),
    triple_string_literal: _ => token(regex_of(syntax.literals.string.multi_line.pattern)),

    underscore: _ => token(syntax.identifiers.underscore),

    identifier: _ => token(regex_of(syntax.identifiers.pattern)),
  }
});
