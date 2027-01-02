// Starter project templates: the single source for the form's ZIP download and
// the AI prompt on the "Create a Project" page. Plain JS with no imports, so it
// runs in the browser and in Node (to write a project to disk and test it).

export const DATABASES = { none: 'None', pgsql: 'PostgreSQL', mysql: 'MySQL' };

export const FEATURES = [
    { id: 'scheduling', label: 'Scheduled job', hint: 'Adds #[EnableScheduling] and a cron job that runs every minute.' },
    { id: 'caching', label: 'Caching', hint: 'Adds #[EnableCaching] and a slow report that is kept for a minute.' },
    { id: 'async', label: 'Async methods', hint: 'Adds #[EnableAsync] and an email that is sent after the response.' },
    { id: 'openapi', label: 'OpenAPI', hint: 'Describes your API at /openapi.json.' },
    { id: 'actuator', label: 'Health and metrics', hint: 'Health check and Prometheus metrics.' },
    { id: 'mcp', label: 'MCP tool for AI agents', hint: 'Lets an AI agent call the greeting as a tool at /mcp.' },
    { id: 'doctrine', library: true, needsDatabase: true, label: 'Doctrine ORM', hint: 'Notes become an entity class instead of SQL. Needs a database.' },
    // The rest is from the suvera/winter-modules package. Memcache is left out because the
    // Docker images lack its PHP extension, Security because it needs a login provider.
    { id: 'redis', library: true, label: 'Redis', hint: 'A Redis client and a small visit counter endpoint.' },
    { id: 'kafka', library: true, label: 'Kafka', hint: 'Publishes events and reads them back in a worker.' },
    { id: 'sqs', library: true, label: 'Amazon SQS', hint: 'Sends messages to a queue and reads them in a worker.' },
    { id: 's3', library: true, label: 'Amazon S3 storage', hint: 'Saves and lists files. Uses MinIO on your machine.' },
    { id: 'opensearch', library: true, label: 'OpenSearch', hint: 'Adds articles and finds them by their text.' },
    { id: 'eureka', library: true, label: 'Service discovery', hint: 'Registers your service in Consul and finds others by name.' },
    { id: 'scim', library: true, needsDatabase: true, label: 'SCIM user sync', hint: 'Lets Okta, Entra ID and others manage your users. Needs a database.' },
    { id: 'saml', library: true, label: 'SAML single sign-on', hint: 'People sign in with their company account. Adds Redis for the sessions.' },
    { id: 'dtce', library: true, label: 'Background tasks (DTCE)', hint: 'Hands slow work to separate worker processes.' },
];

export const DEFAULTS = { name: 'hello-winter', namespace: 'acme\\hello', port: 8080, database: 'pgsql', features: ['openapi', 'actuator'] };

// Reserved words PHP does not allow as a namespace segment in practice.
const RESERVED = new Set(('abstract and array as break callable case catch class clone const continue declare default do echo else '
    + 'elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends final finally fn for foreach function '
    + 'global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private '
    + 'protected public readonly require require_once return static switch throw trait try unset use var while xor yield').split(' '));

/** Returns a map of field => message; empty when everything is valid. */
export function validate(o) {
    const errors = {};
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.name) || o.name.length > 60) {
        errors.name = 'Use lowercase letters, digits and single dashes, like hello-winter.';
    }
    const parts = o.namespace.split('\\');
    if (!parts.every((p) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(p))) {
        errors.namespace = 'Use names separated by single backslashes, like acme\\hello.';
    } else if (parts.some((p) => RESERVED.has(p.toLowerCase()))) {
        errors.namespace = `"${parts.find((p) => RESERVED.has(p.toLowerCase()))}" is a reserved PHP word. Choose another name.`;
    } else if (/^dev\\winterframework(\\|$)/i.test(o.namespace)) {
        errors.namespace = 'dev\\winterframework belongs to the framework. Choose your own namespace.';
    }
    if (!Number.isInteger(o.port) || o.port < 1024 || o.port > 65535) {
        errors.port = 'Use a port from 1024 to 65535.';
    }
    return errors;
}

const lines = (...a) => a.flat(Infinity).filter((l) => l !== null && l !== false).join('\n') + '\n';

// The same classes as on the docs page modules/scim.mdx.
const SCIM_USERS = String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\scim;

use dev\winterframework\pdbc\PdbcTemplate;
use dev\winterframework\scim\filter\FilterMatcher;
use dev\winterframework\scim\protocol\ListQuery;
use dev\winterframework\scim\protocol\ScimErrorType;
use dev\winterframework\scim\protocol\ScimException;
use dev\winterframework\scim\schema\ResourceType;
use dev\winterframework\scim\server\ScimPage;
use dev\winterframework\scim\server\ScimResourceService;
use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\Service;

#[Service]
class ScimUserService implements ScimResourceService {
    #[Autowired]
    private PdbcTemplate $pdbc;

    public function resourceType(): ResourceType {
        return ResourceType::user();
    }

    public function list(ListQuery $query): ScimPage {
        $rows = $this->pdbc->queryForList('SELECT data FROM scim_users ORDER BY id');
        $users = array_map(static fn(array $row): array => json_decode($row['data'], true), $rows);
        if ($query->filter !== null) {
            $matcher = new FilterMatcher($this->resourceType());
            $users = array_values(array_filter($users, static fn(array $user): bool => $matcher->matches($query->filter, $user)));
        }

        return new ScimPage(array_slice($users, $query->offset(), $query->count), count($users));
    }

    public function get(string $id): ?array {
        $rows = $this->pdbc->queryForList('SELECT data FROM scim_users WHERE id = :id', ['id' => $id]);

        return $rows === [] ? null : json_decode($rows[0]['data'], true);
    }

    public function create(array $resource): array {
        $user = ['id' => bin2hex(random_bytes(16))] + $this->clean($resource);
        $user['meta'] = ['created' => $this->now(), 'lastModified' => $this->now()];
        $this->refuseTakenName($user);
        $this->pdbc->update('INSERT INTO scim_users (id, user_name, data) VALUES (:id, :name, :data)', $this->row($user));

        return $user;
    }

    public function replace(string $id, array $resource): array {
        $created = $this->get($id)['meta']['created'] ?? $this->now();
        $user = ['id' => $id] + $this->clean($resource);
        $user['meta'] = ['created' => $created, 'lastModified' => $this->now()];
        $this->refuseTakenName($user);
        $this->pdbc->update('UPDATE scim_users SET user_name = :name, data = :data WHERE id = :id', $this->row($user));

        return $user;
    }

    public function delete(string $id): void {
        $this->pdbc->update('DELETE FROM scim_users WHERE id = :id', ['id' => $id]);
    }

    private function refuseTakenName(array $user): void {
        $rows = $this->pdbc->queryForList('SELECT id FROM scim_users WHERE user_name = :name AND id <> :id',
            ['name' => strtolower($user['userName']), 'id' => $user['id']]);
        if ($rows !== []) {
            throw new ScimException(409, ScimErrorType::UNIQUENESS, 'userName is taken');
        }
    }

    /** Never store the password a client may send. */
    private function clean(array $resource): array {
        unset($resource['password'], $resource['schemas'], $resource['id'], $resource['meta']);

        return $resource;
    }

    private function row(array $user): array {
        return ['id' => $user['id'], 'name' => strtolower($user['userName']), 'data' => json_encode($user, JSON_THROW_ON_ERROR)];
    }

    private function now(): string {
        return gmdate('Y-m-d\TH:i:s\Z');
    }
}
`;
const SCIM_CONTROLLER = String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\scim;

use dev\winterframework\core\web\ControllerInterceptor;
use dev\winterframework\scim\protocol\ScimException;
use dev\winterframework\scim\server\ScimEndpoint;
use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\RestController;
use dev\winterframework\stereotype\Value;
use dev\winterframework\stereotype\web\DeleteMapping;
use dev\winterframework\stereotype\web\GetMapping;
use dev\winterframework\stereotype\web\PatchMapping;
use dev\winterframework\stereotype\web\PathVariable;
use dev\winterframework\stereotype\web\PostMapping;
use dev\winterframework\stereotype\web\PutMapping;
use dev\winterframework\stereotype\web\RequestMapping;
use dev\winterframework\web\http\HttpRequest;
use dev\winterframework\web\http\ResponseEntity;
use ReflectionMethod;

#[RestController]
#[RequestMapping(path: '/scim/v2')]
class ScimController implements ControllerInterceptor {
    #[Autowired]
    private ScimUserService $users;

    #[Value('${'$'}{scim.baseUrl}')]
    private string $baseUrl;

    #[Value('${'$'}{scim.token}')]
    private string $token;

    public function preHandle(HttpRequest $request, ResponseEntity $response, ReflectionMethod $handler): bool {
        $sent = $request->getFirstHeader('Authorization') ?? '';
        if ($this->token !== '' && hash_equals('Bearer ' . $this->token, $sent)) {
            return true;
        }
        $response->merge(ScimEndpoint::error(new ScimException(401, null, 'Unauthorized')));

        return false;
    }

    public function postHandle(HttpRequest $request, ResponseEntity $response, ReflectionMethod $handler): void {
    }

    #[GetMapping(path: '/ServiceProviderConfig')]
    public function config(): ResponseEntity {
        return $this->scim()->serviceProviderConfig();
    }

    #[GetMapping(path: '/ResourceTypes')]
    public function resourceTypes(): ResponseEntity {
        return $this->scim()->resourceTypes();
    }

    #[GetMapping(path: '/Schemas')]
    public function schemas(): ResponseEntity {
        return $this->scim()->schemas();
    }

    #[GetMapping(path: '/Users')]
    public function list(HttpRequest $request): ResponseEntity {
        return $this->scim()->list('User', $request);
    }

    #[PostMapping(path: '/Users')]
    public function create(HttpRequest $request): ResponseEntity {
        return $this->scim()->create('User', $request);
    }

    #[PostMapping(path: '/Users/.search')]
    public function search(HttpRequest $request): ResponseEntity {
        return $this->scim()->search('User', $request);
    }

    #[GetMapping(path: '/Users/{id}')]
    public function get(HttpRequest $request, #[PathVariable] string $id): ResponseEntity {
        return $this->scim()->get('User', $id, $request);
    }

    #[PutMapping(path: '/Users/{id}')]
    public function replace(HttpRequest $request, #[PathVariable] string $id): ResponseEntity {
        return $this->scim()->replace('User', $id, $request);
    }

    #[PatchMapping(path: '/Users/{id}')]
    public function patch(HttpRequest $request, #[PathVariable] string $id): ResponseEntity {
        return $this->scim()->patch('User', $id, $request);
    }

    #[DeleteMapping(path: '/Users/{id}')]
    public function delete(#[PathVariable] string $id): ResponseEntity {
        return $this->scim()->delete('User', $id);
    }

    private function scim(): ScimEndpoint {
        return new ScimEndpoint($this->baseUrl, [$this->users], maxResults: 200);
    }
}
`;

// The same classes as on the docs page modules/saml.mdx.
const SAML = {
    SamlController: String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\saml;

use dev\winterframework\data\redis\phpredis\PhpRedisTemplate;
use dev\winterframework\saml\IdentityProviderSettings;
use dev\winterframework\saml\SamlException;
use dev\winterframework\saml\SamlServiceProvider;
use dev\winterframework\saml\ServiceProviderSettings;
use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\RestController;
use dev\winterframework\stereotype\Value;
use dev\winterframework\stereotype\web\GetMapping;
use dev\winterframework\stereotype\web\PostMapping;
use dev\winterframework\util\log\Wlf4p;
use dev\winterframework\web\http\HttpRequest;
use dev\winterframework\web\http\HttpStatus;
use dev\winterframework\web\http\ResponseEntity;
use dev\winterframework\web\session\SessionManager;
use dev\winterframework\web\session\SessionOptions;
use SessionHandlerInterface;

#[RestController]
class SamlController {
    use Wlf4p;

    #[Autowired]
    private PhpRedisTemplate $redis;

    #[Autowired]
    private RedisReplayStore $replayStore;

    #[Autowired]
    private SessionManager $sessions;

    #[Autowired]
    private SessionHandlerInterface $sessionStore;

    #[Value('${'$'}{saml.appUrl}')]
    private string $appUrl;

    #[Value('${'$'}{saml.idpEntityId}')]
    private string $idpEntityId;

    #[Value('${'$'}{saml.idpSsoUrl}')]
    private string $idpSsoUrl;

    #[Value('${'$'}{saml.idpCertificateFile}')]
    private string $idpCertificateFile;

    #[GetMapping(path: '/saml/login')]
    public function login(): ResponseEntity {
        $redirect = new SamlServiceProvider()->startLogin($this->app(), $this->idp());
        // The person has ten minutes to sign in.
        $this->redis->setEx('saml:request:' . $redirect->requestId, 600, '1');

        return ResponseEntity::movedAway()->withHeader('Location', $redirect->url);
    }

    #[PostMapping(path: '/saml/acs')]
    public function acs(HttpRequest $request): ResponseEntity {
        $saml = new SamlServiceProvider();
        $post = $request->getPostParams();
        $requestId = $saml->inResponseTo($post);
        // getDel: every request can be answered only once.
        $known = $requestId !== null && $this->redis->getDel('saml:request:' . $requestId);

        try {
            $person = $saml->finishLogin($this->app(), $this->idp(), $post, $known ? $requestId : null, $this->replayStore);
        } catch (SamlException $e) {
            // The log gets the reason. The browser gets no details.
            self::logWarning('SAML sign-in refused: ' . $e->getMessage());

            return ResponseEntity::status(HttpStatus::$FORBIDDEN)->withJson(['error' => 'Sign-in failed']);
        }

        $options = new SessionOptions(name: 'SID', expirySecs: 3600, secure: str_starts_with($this->appUrl, 'https://'));
        $session = $this->sessions->open($request, $this->sessionStore, $options);
        $session->regenerateId();
        $session->setUsername($person->nameId);

        $response = ResponseEntity::movedAway()->withHeader('Location', '/api/me');
        $this->sessions->commit($session, $response, $this->sessionStore, $options);

        return $response;
    }

    #[GetMapping(path: '/saml/metadata')]
    public function metadata(): ResponseEntity {
        return ResponseEntity::ok(new SamlServiceProvider()->metadata($this->app()))
            ->withContentType('application/samlmetadata+xml');
    }

    private function app(): ServiceProviderSettings {
        return new ServiceProviderSettings($this->appUrl . '/saml/metadata', $this->appUrl . '/saml/acs');
    }

    private function idp(): IdentityProviderSettings {
        return new IdentityProviderSettings($this->idpEntityId, $this->idpSsoUrl, [file_get_contents($this->idpCertificateFile)]);
    }
}
`,
    MeController: String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\saml;

use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\RestController;
use dev\winterframework\stereotype\web\GetMapping;
use dev\winterframework\web\http\HttpRequest;
use dev\winterframework\web\http\HttpStatus;
use dev\winterframework\web\http\ResponseEntity;
use dev\winterframework\web\session\SessionManager;
use dev\winterframework\web\session\SessionOptions;
use SessionHandlerInterface;

#[RestController]
class MeController {
    #[Autowired]
    private SessionManager $sessions;

    #[Autowired]
    private SessionHandlerInterface $sessionStore;

    #[GetMapping(path: '/api/me')]
    public function me(HttpRequest $request): ResponseEntity {
        $session = $this->sessions->open($request, $this->sessionStore, new SessionOptions(name: 'SID'));
        if ($session->getUsername() === '') {
            return ResponseEntity::status(HttpStatus::$UNAUTHORIZED)->withJson(['error' => 'Open /saml/login first']);
        }

        return ResponseEntity::ok(['username' => $session->getUsername()]);
    }
}
`,
    RedisReplayStore: String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\saml;

use dev\winterframework\data\redis\phpredis\PhpRedisTemplate;
use dev\winterframework\saml\SamlReplayStore;
use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\Component;

#[Component]
class RedisReplayStore implements SamlReplayStore {
    #[Autowired]
    private PhpRedisTemplate $redis;

    public function claim(string $assertionId, int $expiresAt): bool {
        $seconds = max(1, $expiresAt - time());

        // nx: only the first caller gets true.
        return (bool)$this->redis->set('saml:used:' . hash('sha256', $assertionId), '1', ['nx', 'ex' => $seconds]);
    }
}
`,
    SessionConfig: String.raw`<?php
declare(strict_types=1);

namespace NAMESPACE\saml;

use dev\winterframework\data\redis\phpredis\PhpRedisTemplate;
use dev\winterframework\data\redis\session\RedisSessionStore;
use dev\winterframework\stereotype\Autowired;
use dev\winterframework\stereotype\Bean;
use dev\winterframework\stereotype\Configuration;
use SessionHandlerInterface;

#[Configuration]
class SessionConfig {
    #[Autowired]
    private PhpRedisTemplate $redis;

    #[Bean]
    public function sessionStore(): SessionHandlerInterface {
        return new RedisSessionStore($this->redis, keyPrefix: 'hello:session:', ttlSecs: 3600);
    }
}
`,
};

/** Returns { 'path/in/project': 'content' }. */
export function generate(o) {
    // SAML keeps its sessions and pending logins in Redis.
    const has = (f) => (o.features.includes(f) || (f === 'redis' && o.features.includes('saml'))) && (o.database !== 'none' || !FEATURES.find((x) => x.id === f).needsDatabase);
    const ns = o.namespace;
    const nsq = ns.replaceAll('\\', '\\\\'); // inside JSON and PHP single quotes
    const db = o.database !== 'none' ? o.database : null;
    const pg = db === 'pgsql';
    const modules = FEATURES.some((f) => f.library && f.id !== 'doctrine' && has(f.id));
    const hooks = Boolean(db || has('redis') || has('sqs') || has('s3') || has('opensearch') || has('eureka'));
    const image = `suvera/winter-boot${db === 'mysql' ? '-mysql' : ''}${hooks ? '-hookall' : ''}:latest`;
    const files = {};
    const php = (uses, body, namespace = ns) => lines('<?php', 'declare(strict_types=1);', '', `namespace ${namespace};`, '',
        [...uses].sort().map((u) => `use ${u};`), uses.length ? '' : null, body);

    files['composer.json'] = JSON.stringify({
        name: `app/${o.name}`,
        type: 'project',
        require: {
            php: '>=8.5',
            'suvera/winter-boot': '^2.4.6',
            ...(modules ? { 'suvera/winter-modules': has('eureka') ? '^2.4.4' : '^2.4' } : {}),
            ...(has('doctrine') ? { 'suvera/winter-doctrine': '^2.4' } : {}),
        },
        autoload: { 'psr-4': { [`${ns}\\`]: 'src/' } },
        config: { 'allow-plugins': { 'php-http/discovery': true, 'tbachert/spi': true, ...(modules ? { 'simplesamlphp/composer-xmlprovider-installer': false } : {}) } },
        'minimum-stability': 'dev',
        'prefer-stable': true,
    }, null, 4) + '\n';

    files['Application.php'] = lines(
        '<?php', 'declare(strict_types=1);', '',
        'use dev\\winterframework\\core\\app\\WinterWebSwooleApplication;',
        'use dev\\winterframework\\stereotype\\WinterBootApplication;',
        has('caching') && 'use dev\\winterframework\\stereotype\\cache\\EnableCaching;',
        has('async') && 'use dev\\winterframework\\stereotype\\task\\EnableAsync;',
        has('scheduling') && 'use dev\\winterframework\\stereotype\\task\\EnableScheduling;',
        db && 'use dev\\winterframework\\stereotype\\txn\\EnableTransactionManagement;',
        '', "require_once __DIR__ . '/vendor/autoload.php';", '',
        '#[WinterBootApplication(',
        "    configDirectory: [__DIR__ . '/config'],",
        `    scanNamespaces: [['${nsq}', __DIR__ . '/src']]`,
        ')]',
        has('scheduling') && '#[EnableScheduling] // without it, #[Scheduled] is ignored',
        has('caching') && '#[EnableCaching] // without it, #[Cacheable] is ignored',
        has('async') && '#[EnableAsync] // without it, #[Async] methods run at once',
        db && '#[EnableTransactionManagement] // without it, #[Transactional] is ignored',
        'class Application {',
        '    public static function main(): void {',
        '        (new WinterWebSwooleApplication())->run(self::class);',
        '    }', '}', '', 'Application::main();');

    files['config/application.yml'] = lines(
        'server:', `    port: ${o.port}`, '    address: 0.0.0.0',
        hooks && ['    swoole:', '        # Database and network calls let other requests run while they wait.', '        hook_flags: [SWOOLE_HOOK_ALL, -SWOOLE_HOOK_CURL]'],
        '', 'winter:', '    application:', `        name: ${o.name}`, `        id: ${o.name}`, '        version: 1.0.0',
        has('openapi') && ['    openapi:', '        enabled: true'],
        has('actuator') && ['    prometheus:', '        # Shares metrics between workers; needs the APCu extension (the Docker image has it).',
            '        beanClass: Prometheus\\Storage\\APC'],
        has('dtce') && ['    queue:', '        # Internal port of the queue that the background workers share.', '        port: 7881'],
        (hooks || has('kafka')) && ['', 'propertySources:', '    -   name: env', '        provider: dev\\winterframework\\io\\EnvPropertySource'],
        db && ['', 'datasource:', '    -   name: defaultdb', '        isPrimary: true',
            `        url: "$env.DB_URL || '${pg ? 'pgsql:host=127.0.0.1;port=5432;dbname=app' : 'mysql:host=127.0.0.1;port=3306;dbname=app'}'"`,
            '        username: "$env.DB_USERNAME || app"', '        password: "$env.DB_PASSWORD"',
            '        driverClass: dev\\winterframework\\pdbc\\pdo\\PdoDataSource',
            '        migrations:', '            enabled: true',
            has('doctrine') && ['        doctrine:', '            entityPaths:', '                - /app/src/model   # the path inside the Docker image']],
        has('actuator') && ['', 'management:', '    endpoints:', '        enabled: true', '    endpoint:',
            '        health:', '            enabled: true', '            path: "actuator/health"',
            '        prometheus:', '            enabled: true', '            path: "actuator/prometheus"'],
        has('scim') && ['', 'scim:', `    baseUrl: "$env.SCIM_BASE_URL || 'http://127.0.0.1:${o.port}/scim/v2'"`, '    token: "$env.SCIM_TOKEN"'],
        has('saml') && ['', 'saml:', `    appUrl: "$env.APP_URL || 'http://127.0.0.1:${o.port}'"`, '    idpEntityId: "$env.SAML_IDP_ENTITY_ID"',
            '    idpSsoUrl: "$env.SAML_IDP_SSO_URL"', '    idpCertificateFile: "$env.SAML_IDP_CERTIFICATE_FILE"'],
        FEATURES.some((f) => f.library && f.id !== 'scim' && f.id !== 'saml' && has(f.id)) && ['', 'modules:', has('doctrine') && ['    -   module: dev\\winterframework\\doctrine\\DoctrineModule', '        enabled: true'], [['redis', 'data\\redis\\RedisModule'], ['kafka', 'kafka\\KafkaModule'], ['sqs', 'sqs\\SqsModule'],
            ['s3', 's3\\S3Module'], ['opensearch', 'opensearch\\OpenSearchModule'], ['eureka', 'eureka\\EurekaModule'], ['dtce', 'dtce\\DtceModule']].filter(([id]) => has(id))
            .map(([id, cls]) => [`    -   module: dev\\winterframework\\${cls}`, '        enabled: true', `        configFile: ${id}-config.yml`])]);

    files['src/service/GreetingService.php'] = php(['dev\\winterframework\\stereotype\\Service'], [
        '#[Service]', 'class GreetingService {', '    public function greet(string $name): string {',
        "        return sprintf('Hello, %s!', $name);", '    }', '}'], `${ns}\\service`);

    files['src/controller/GreetingController.php'] = php([
        `${ns}\\service\\GreetingService`,
        'dev\\winterframework\\stereotype\\Autowired', 'dev\\winterframework\\stereotype\\RestController',
        'dev\\winterframework\\stereotype\\web\\GetMapping', 'dev\\winterframework\\stereotype\\web\\RequestParam',
        ...(has('mcp') ? ['dev\\winterframework\\stereotype\\mcp\\McpTool'] : []),
    ], [
        '#[RestController]', 'class GreetingController {', '    #[Autowired]', '    private GreetingService $greetings;', '',
        '    /**', '     * Greet somebody by name.', '     *', '     * @param string $name who to greet', '     */',
        "    #[GetMapping(path: '/api/greet')]", has('mcp') && '    #[McpTool]',
        "    public function greet(#[RequestParam(required: false)] string $name = 'World'): array {",
        "        return ['message' => $this->greetings->greet($name)];", '    }', '}'], `${ns}\\controller`);

    if (db) {
        files['src/model/NewNote.php'] = php([
            'dev\\winterframework\\validation\\constraints\\Length', 'dev\\winterframework\\validation\\constraints\\NotBlank',
        ], ['/** Request body of POST /api/notes. */', 'class NewNote {', '    #[NotBlank]', '    #[Length(max: 200)]',
            '    public string $text;', '}'], `${ns}\\model`);
        if (has('doctrine')) {
            files['src/model/Note.php'] = php(['Doctrine\\ORM\\Mapping\\Column', 'Doctrine\\ORM\\Mapping\\Entity', 'Doctrine\\ORM\\Mapping\\GeneratedValue',
                'Doctrine\\ORM\\Mapping\\Id', 'Doctrine\\ORM\\Mapping\\Table'], ['#[Entity]', "#[Table(name: 'notes')]", 'class Note {',
                '    #[Id]', `    #[GeneratedValue(strategy: 'IDENTITY')]`, "    #[Column(type: 'bigint')]", '    public private(set) ?int $id = null;', '',
                '    public function __construct(', '        #[Column(length: 200)]', '        public private(set) string $text,', '    ) {', '    }', '}'], `${ns}\\model`);
        }
        files['src/service/NoteService.php'] = has('doctrine') ? php([`${ns}\\model\\Note`, 'Doctrine\\ORM\\EntityManager', 'dev\\winterframework\\stereotype\\Autowired',
            'dev\\winterframework\\stereotype\\Service', 'dev\\winterframework\\txn\\stereotype\\Transactional',
        ], ['#[Service]', 'class NoteService {', '    // Every request gets its own EntityManager behind this one.', '    #[Autowired]', '    private EntityManager $em;', '',
            '    public function latest(): array {', "        $notes = $this->em->getRepository(Note::class)->findBy([], ['id' => 'DESC'], 50);", '',
            "        return array_map(static fn(Note $note): array => ['id' => $note->id, 'text' => $note->text], $notes);", '    }', '',
            "    #[Transactional(transactionManager: 'defaultdb-doctrine-emtxn')]", '    public function add(string $text): void {',
            '        $this->em->persist(new Note($text));', '    }', '}'], `${ns}\\service`) : php([
            'dev\\winterframework\\pdbc\\PdbcTemplate', 'dev\\winterframework\\stereotype\\Autowired',
            'dev\\winterframework\\stereotype\\Service', 'dev\\winterframework\\txn\\stereotype\\Transactional',
        ], ['#[Service]', 'class NoteService {', '    #[Autowired]', '    private PdbcTemplate $pdbc;', '',
            '    public function latest(): array {',
            "        $rows = $this->pdbc->queryForList('SELECT id, text FROM notes ORDER BY id DESC LIMIT 50');", '',
            "        return array_map(static fn(array $row): array => ['id' => $row['id'], 'text' => $row['text']], $rows);", '    }', '',
            '    #[Transactional]', '    public function add(string $text): void {',
            "        $this->pdbc->update('INSERT INTO notes (text) VALUES (:text)', ['text' => $text]);", '    }', '}'], `${ns}\\service`);
        files['src/controller/NoteController.php'] = php([
            `${ns}\\model\\NewNote`, `${ns}\\service\\NoteService`,
            'dev\\winterframework\\stereotype\\Autowired', 'dev\\winterframework\\stereotype\\RestController',
            'dev\\winterframework\\stereotype\\web\\GetMapping', 'dev\\winterframework\\stereotype\\web\\PostMapping',
            'dev\\winterframework\\stereotype\\web\\RequestBody',
        ], ['#[RestController]', 'class NoteController {', '    #[Autowired]', '    private NoteService $notes;', '',
            "    #[GetMapping(path: '/api/notes')]", '    public function list(): array {', '        return $this->notes->latest();', '    }', '',
            "    #[PostMapping(path: '/api/notes')]", '    public function add(#[RequestBody] NewNote $note): array {',
            '        $this->notes->add($note->text);', '', "        return ['saved' => true];", '    }', '}'], `${ns}\\controller`);
        files['migrations/defaultdb/001-create-notes.sql'] = lines('CREATE TABLE notes (',
            pg ? '    id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,' : '    id   BIGINT AUTO_INCREMENT PRIMARY KEY,',
            '    text VARCHAR(200) NOT NULL', ');');
        files['bin/migrate.php'] = lines('<?php', 'declare(strict_types=1);', '',
            'use dev\\winterframework\\core\\app\\WinterMigrationApplication;', 'use dev\\winterframework\\stereotype\\WinterBootApplication;', '',
            "require_once dirname(__DIR__) . '/vendor/autoload.php';", '', '#[WinterBootApplication(',
            "    configDirectory: [__DIR__ . '/../config'],", `    scanNamespaces: [['${nsq}', __DIR__ . '/../src']]`, ')]',
            'class MigrationApplication {', '    public static function main(): void {',
            '        (new WinterMigrationApplication())->run(self::class);', '    }', '}', '', 'MigrationApplication::main();');
    }

    if (has('redis')) {
        files['config/redis-config.yml'] = lines('phpredis:', '    singles:', '        -   name: mainRedis',
            '            host: "$env.REDIS_HOST || 127.0.0.1"', '            port: 6379');
        files['src/controller/VisitController.php'] = php([
            'dev\\winterframework\\data\\redis\\phpredis\\PhpRedisTemplate', 'dev\\winterframework\\stereotype\\Autowired',
            'dev\\winterframework\\stereotype\\RestController', 'dev\\winterframework\\stereotype\\web\\PostMapping',
        ], ['#[RestController]', 'class VisitController {', '    #[Autowired]', '    private PhpRedisTemplate $redis;', '',
            "    #[PostMapping(path: '/api/visits')]", '    public function visit(): array {',
            "        return ['visits' => $this->redis->incr('visits')];", '    }', '}'], `${ns}\\controller`);
    }

    const web = ['dev\\winterframework\\stereotype\\Autowired', 'dev\\winterframework\\stereotype\\RestController',
        'dev\\winterframework\\stereotype\\web\\PostMapping', 'dev\\winterframework\\stereotype\\web\\RequestParam'];
    const get = 'dev\\winterframework\\stereotype\\web\\GetMapping';

    if (has('kafka')) {
        files['config/kafka-config.yml'] = lines('bootstrap.servers: "$env.KAFKA_SERVERS || 127.0.0.1:9092"', '', 'producers:', '    -   name: events', '        topic: events', '',
            'consumers:', `    -   name: ${o.name}`, '        topics: [events]', '        workerNum: 1', `        workerClass: ${ns}\\consumer\\EventConsumer`,
            '        auto.offset.reset: earliest');
        files['src/controller/EventController.php'] = php([...web, 'dev\\winterframework\\kafka\\KafkaService'], [
            '#[RestController]', 'class EventController {', '    #[Autowired]', '    private KafkaService $kafka;', '',
            "    #[PostMapping(path: '/api/events')]", '    public function publish(#[RequestParam] string $text): array {',
            "        $this->kafka->produce('events', $text, null); // the last value is the key", '', "        return ['published' => true];", '    }', '}'], `${ns}\\controller`);
        files['src/consumer/EventConsumer.php'] = php(['dev\\winterframework\\kafka\\consumer\\AbstractConsumer', 'dev\\winterframework\\kafka\\consumer\\ConsumerRecords'], [
            '/** Runs in its own process. Kafka marks an event as read after consume() returns. */',
            'class EventConsumer extends AbstractConsumer {', '    public function consume(ConsumerRecords $records): void {', '        foreach ($records as $record) {',
            "            self::logInfo('Kafka event: ' . $record->getValue());", '        }', '    }', '}'], `${ns}\\consumer`);
    }

    if (has('sqs')) {
        files['config/sqs-config.yml'] = lines('# Local development talks to ElasticMQ. On AWS, set your region and remove', '# endpoint and credentials to use the IAM role of the machine.',
            'sqs:', '    connections:', '        -   name: mainSqs', '            version: latest', '            region: us-east-1',
            '            endpoint: "$env.SQS_ENDPOINT || \'http://127.0.0.1:9324\'"', '            credentials:', '                key: local', '                secret: local', '',
            '    consumers:', '        -   name: messages-consumer', '            connection: mainSqs', '            queueName: messages', '            waitTimeSeconds: 5',
            '            workerNum: 1', `            workerClass: ${ns}\\consumer\\MessageConsumer`);
        files['docker/elasticmq.conf'] = lines('include classpath("application.conf")', '', '# Queues created when the local SQS server starts.', 'queues {', '    messages {}', '}');
        files['src/controller/MessageController.php'] = php([...web, 'dev\\winterframework\\sqs\\SqsService'], [
            '#[RestController]', 'class MessageController {', '    #[Autowired]', '    private SqsService $sqs;', '',
            "    #[PostMapping(path: '/api/messages')]", '    public function send(#[RequestParam] string $text): array {',
            "        return ['sent' => $this->sqs->send('mainSqs', 'messages', $text)];", '    }', '}'], `${ns}\\controller`);
        files['src/consumer/MessageConsumer.php'] = php(['dev\\winterframework\\sqs\\consumer\\AbstractConsumer', 'dev\\winterframework\\sqs\\consumer\\ConsumerRecords'], [
            '/** Runs in its own process. A message is deleted from the queue after consume() returns. */',
            'class MessageConsumer extends AbstractConsumer {', '    public function consume(ConsumerRecords $records): void {', '        foreach ($records as $record) {',
            "            self::logInfo('SQS message: ' . $record->getBody());", '        }', '    }', '}'], `${ns}\\consumer`);
    }

    if (has('s3')) {
        files['config/s3-config.yml'] = lines('# Local development talks to MinIO. On AWS, set your region and remove endpoint,', '# use_path_style_endpoint and credentials to use the IAM role of the machine.',
            's3:', '    -   name: mainS3', '        version: latest', '        region: us-east-1', '        endpoint: "$env.S3_ENDPOINT || \'http://127.0.0.1:9000\'"',
            '        use_path_style_endpoint: true', '        credentials:', '            key: "$env.S3_KEY || app"', '            secret: "$env.S3_SECRET"');
        files['src/controller/FileController.php'] = php([...web, get, 'dev\\winterframework\\s3\\S3Template'], [
            '#[RestController]', 'class FileController {', "    private const string BUCKET = 'files';", '', '    #[Autowired]', '    private S3Template $s3;', '',
            "    #[PostMapping(path: '/api/files')]", '    public function save(#[RequestParam] string $name, #[RequestParam] string $text): array {',
            "        $this->s3->putObject(['Bucket' => self::BUCKET, 'Key' => $name, 'Body' => $text, 'ContentType' => 'text/plain']);", '',
            "        return ['saved' => $name];", '    }', '', "    #[GetMapping(path: '/api/files')]", '    public function list(): array {',
            "        $result = $this->s3->listObjectsV2(['Bucket' => self::BUCKET, 'MaxKeys' => 50]);", '',
            "        return array_column($result['Contents'] ?? [], 'Key');", '    }', '}'], `${ns}\\controller`);
    }

    if (has('opensearch')) {
        files['config/opensearch-config.yml'] = lines('# The local server has no login. For a real one, use https and add username and password.', 'opensearch:', '    -   name: mainSearch', '        hosts:',
            '            - "$env.OPENSEARCH_URL || \'http://127.0.0.1:9200\'"', '        retries: 3');
        files['src/controller/ArticleController.php'] = php([...web, get, 'dev\\winterframework\\opensearch\\OpenSearchTemplate'], [
            '#[RestController]', 'class ArticleController {', "    private const string INDEX = 'articles';", '', '    #[Autowired]', '    private OpenSearchTemplate $search;', '',
            "    #[PostMapping(path: '/api/articles')]", '    public function add(#[RequestParam] string $text): array {',
            '        // refresh makes the article searchable at once; leave it out when you add many.',
            "        $result = $this->search->index(['index' => self::INDEX, 'body' => ['text' => $text], 'refresh' => true]);", '',
            "        return ['id' => $result['_id']];", '    }', '', "    #[GetMapping(path: '/api/articles')]", '    public function find(#[RequestParam] string $q): array {',
            '        $result = $this->search->search([', "            'index' => self::INDEX,", "            'ignore_unavailable' => true, // no articles yet",
            "            'body' => ['query' => ['match' => ['text' => $q]]],", '        ]);', '',
            "        return array_map(static fn(array $hit): string => $hit['_source']['text'], $result['hits']['hits']);", '    }', '}'], `${ns}\\controller`);
    }

    if (has('eureka')) {
        files['config/eureka-config.yml'] = lines('consul:', '    -   name: mainConsul', '        serviceUrl: "$env.CONSUL_URL || \'http://127.0.0.1:8500\'"');
        files['src/controller/ServiceController.php'] = php([...web, get, 'dev\\winterframework\\eureka\\consul\\CatalogRegistration', 'dev\\winterframework\\eureka\\consul\\DiscoveryClient'], [
            '#[RestController]', 'class ServiceController {', '    #[Autowired]', '    private DiscoveryClient $consul;', '',
            "    #[PostMapping(path: '/api/services')]", '    public function register(): array {', '        // In a real service, do this when the app starts.',
            '        $this->consul->register(new CatalogRegistration(', '            node: gethostname(),', '            address: gethostbyname(gethostname()),',
            `            serviceName: '${o.name}',`, `            servicePort: ${o.port},`, '        ));', '', `        return ['registered' => '${o.name}'];`, '    }', '',
            "    #[GetMapping(path: '/api/services')]", '    public function find(#[RequestParam] string $name): array {',
            '        $found = $this->consul->getNodesForService($name);', '',
            "        return array_map(static fn(array $row): string => $row['Address'] . ':' . $row['ServicePort'], $found->data);", '    }', '}'], `${ns}\\controller`);
    }

    if (has('scim')) {
        files['migrations/defaultdb/002-create-scim-users.sql'] = lines('CREATE TABLE scim_users (', '    id        VARCHAR(32)  NOT NULL PRIMARY KEY,',
            '    user_name VARCHAR(255) NOT NULL UNIQUE,', '    data      TEXT         NOT NULL', ');');
        files['src/scim/ScimUserService.php'] = SCIM_USERS.replaceAll('NAMESPACE', () => ns);
        files['src/scim/ScimController.php'] = SCIM_CONTROLLER.replaceAll('NAMESPACE', () => ns);
    }

    if (has('saml')) {
        for (const [name, code] of Object.entries(SAML)) {
            files[`src/saml/${name}.php`] = code.replaceAll('NAMESPACE', () => ns);
        }
    }

    if (has('dtce')) {
        files['config/dtce-config.yml'] = lines('# Disk storage and the shared queue work on one machine. For several machines use', '# the Redis, Kafka or database handlers.',
            'tasks:', '    -   name: wordCount', '        storage:', '            handler: dev\\winterframework\\dtce\\task\\storage\\TaskIOStorageDisk', '            path: /tmp',
            '        worker:', '            total: 2', `            class: ${ns}\\task\\WordCountWorker`, '        queue:', '            handler: dev\\winterframework\\dtce\\task\\storage\\TaskQueueShared');
        files['src/task/WordCountWorker.php'] = php(['dev\\winterframework\\dtce\\task\\worker\\AbstractTaskWorker', 'dev\\winterframework\\dtce\\task\\worker\\TaskOutput',
            'dev\\winterframework\\dtce\\task\\worker\\output\\ArrayOutput'], [
            '/** Runs in a worker process, not in the web process. Put your slow work here. */', 'class WordCountWorker extends AbstractTaskWorker {',
            '    public function work(mixed $input): TaskOutput {', '        $output = new ArrayOutput();',
            "        $output->set(['words' => str_word_count($input['text']), 'workerPid' => getmypid()]);", '', '        return $output;', '    }', '}'], `${ns}\\task`);
        files['src/controller/WordCountController.php'] = php([...web, 'dev\\winterframework\\dtce\\task\\service\\TaskExecutionServiceFactory', 'RuntimeException'], [
            '#[RestController]', 'class WordCountController {', '    #[Autowired]', '    private TaskExecutionServiceFactory $tasks;', '',
            "    #[PostMapping(path: '/api/word-count')]", '    public function count(#[RequestParam] string $text): array {',
            '        // executeTask() waits for the answer. addTask() returns a task id at once.',
            "        $result = $this->tasks->executionService('wordCount')->executeTask(['text' => $text]);",
            '        if (!$result->isSuccess()) {', "            throw new RuntimeException('The wordCount task failed');", '        }', '',
            '        return $result->getResult()->get();', '    }', '}'], `${ns}\\controller`);
    }

    if (has('scheduling')) {
        files['src/job/HeartbeatJob.php'] = php(['dev\\winterframework\\stereotype\\Component',
            'dev\\winterframework\\task\\scheduling\\stereotype\\Scheduled', 'dev\\winterframework\\util\\log\\Wlf4p'],
        ['#[Component]', 'class HeartbeatJob {', '    use Wlf4p;', '', '    // Every minute. Cron fields: minute hour day month weekday.',
            "    #[Scheduled(cron: '* * * * *')]", '    public function beat(): void {', "        self::logInfo('Heartbeat job ran');", '    }', '}'], `${ns}\\job`);
    }

    if (has('caching')) {
        files['src/service/CacheConfig.php'] = php(['dev\\winterframework\\cache\\CacheConfiguration', 'dev\\winterframework\\cache\\CacheManager',
            'dev\\winterframework\\cache\\impl\\InMemoryCache', 'dev\\winterframework\\cache\\impl\\SimpleCacheManager',
            'dev\\winterframework\\stereotype\\Bean', 'dev\\winterframework\\stereotype\\Configuration'], [
            '#[Configuration]', 'class CacheConfig {', '    // Each worker process keeps its own copy of this cache.', '    #[Bean]', '    public function cacheManager(): CacheManager {',
            '        $manager = new SimpleCacheManager();', '        $manager->addCache(new InMemoryCache(', "            'reports',",
            '            CacheConfiguration::get(maximumSize: 1000, expireAfterWriteMs: 60_000)', '        ));', '', '        return $manager;', '    }', '}'], `${ns}\\service`);
        files['src/service/ReportService.php'] = php(['dev\\winterframework\\cache\\stereotype\\Cacheable', 'dev\\winterframework\\stereotype\\Service'], [
            '#[Service]', 'class ReportService {', "    #[Cacheable('reports')]", '    public function build(): array {', '        usleep(500_000); // stands for slow work', '',
            "        return ['createdAt' => gmdate('H:i:s')];", '    }', '}'], `${ns}\\service`);
        files['src/controller/ReportController.php'] = php([`${ns}\\service\\ReportService`, 'dev\\winterframework\\stereotype\\Autowired',
            'dev\\winterframework\\stereotype\\RestController', get], [
            '#[RestController]', 'class ReportController {', '    #[Autowired]', '    private ReportService $reports;', '',
            "    #[GetMapping(path: '/api/report')]", '    public function report(): array {', '        return $this->reports->build();', '    }', '}'], `${ns}\\controller`);
    }

    if (has('async')) {
        files['src/service/WelcomeMailer.php'] = php(['dev\\winterframework\\stereotype\\Service', 'dev\\winterframework\\task\\async\\stereotype\\Async',
            'dev\\winterframework\\util\\log\\Wlf4p'], [
            '#[Service]', 'class WelcomeMailer {', '    use Wlf4p;', '', '    // Runs in a background process. Pass only simple values, such as an id or a text.',
            '    #[Async]', '    public function send(string $name): void {', '        sleep(1); // stands for slow work', "        self::logInfo('Welcome email sent to ' . $name);", '    }', '}'], `${ns}\\service`);
        files['src/controller/WelcomeController.php'] = php([...web, `${ns}\\service\\WelcomeMailer`], [
            '#[RestController]', 'class WelcomeController {', '    #[Autowired]', '    private WelcomeMailer $mailer;', '',
            "    #[PostMapping(path: '/api/welcome')]", '    public function welcome(#[RequestParam] string $name): array {', '        $this->mailer->send($name); // returns at once', '',
            "        return ['queued' => true];", '    }', '}'], `${ns}\\controller`);
    }

    files['Dockerfile'] = lines('FROM composer:2 AS vendor', 'WORKDIR /app', 'COPY composer.json composer.lock* ./',
        'RUN composer install --no-dev --no-interaction --ignore-platform-reqs', 'COPY src/ src/',
        'RUN composer dump-autoload --no-dev --optimize --ignore-platform-reqs', '',
        `FROM ${image}`, 'WORKDIR /app', 'COPY --from=vendor /app/vendor/ vendor/', 'COPY Application.php ./', 'COPY src/ src/', 'COPY config/ config/',
        db && ['COPY bin/ bin/', 'COPY migrations/ migrations/'], '', `EXPOSE ${o.port}`, 'CMD ["php", "Application.php"]');
    files['.dockerignore'] = lines('vendor/', '.git/', '.env');
    files['.gitignore'] = lines('/vendor/', '.env');

    // Local development only: the database is not published to the host.
    const dbEnv = (pad) => db && [`${pad}DB_URL: "${pg ? 'pgsql:host=db;port=5432;dbname=app' : 'mysql:host=db;port=3306;dbname=app'}"`,
        `${pad}DB_USERNAME: app`, `${pad}DB_PASSWORD: local-dev-only`,
        ...(has('scim') ? [`${pad}SCIM_TOKEN: local-dev-only`] : [])];
    const samlEnv = has('saml') ? ['            # Ask the administrator of your identity provider for these three.', '            SAML_IDP_ENTITY_ID: https://idp.example.com/metadata',
        '            SAML_IDP_SSO_URL: https://idp.example.com/sso', '            SAML_IDP_CERTIFICATE_FILE: /app/config/idp.pem'] : [];
    const appEnv = [dbEnv('            ') || [], samlEnv,
        has('redis') ? '            REDIS_HOST: redis' : [],
        has('kafka') ? '            KAFKA_SERVERS: kafka:9092' : [],
        has('sqs') ? '            SQS_ENDPOINT: http://sqs:9324' : [],
        has('s3') ? ['            S3_ENDPOINT: http://s3:9000', '            S3_KEY: app', '            S3_SECRET: local-dev-only'] : [],
        has('opensearch') ? '            OPENSEARCH_URL: http://opensearch:9200' : [],
        has('eureka') ? '            CONSUL_URL: http://consul:8500' : []].flat();
    const needs = [db && ['migrate', 'completed_successfully'], has('redis') && ['redis', 'healthy'], has('kafka') && ['kafka-topics', 'completed_successfully'],
        has('sqs') && ['sqs', 'healthy'], has('s3') && ['s3', 'healthy'], has('opensearch') && ['opensearch', 'healthy'], has('eureka') && ['consul', 'healthy']].filter(Boolean);
    const health = (test) => ['        healthcheck:', `            test: ${test}`, '            interval: 2s', '            timeout: 10s', '            retries: 60'];
    files['compose.yaml'] = lines('# For local development. Use real secrets in production.', 'services:', '    app:', '        build: .', '        ports:',
        `            - "127.0.0.1:${o.port}:${o.port}"`,
        appEnv.length > 0 && ['        environment:', appEnv],
        needs.length > 0 && ['        depends_on:', needs.map(([name, state]) => [`            ${name}:`, `                condition: service_${state}`])],
        db && ['', '    migrate:', '        build: .', '        command: ["php", "bin/migrate.php", "--configDir", "/app/config", "--sqlPath", "/app/migrations"]',
            '        environment:', dbEnv('            '), samlEnv, '        depends_on:', '            db:', '                condition: service_healthy', '', '    db:',
            pg ? ['        image: postgres:17-alpine', '        environment:', '            POSTGRES_DB: app', '            POSTGRES_USER: app',
                '            POSTGRES_PASSWORD: local-dev-only', '        healthcheck:', '            test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "app"]']
                : ['        image: mysql:8.4', '        environment:', '            MYSQL_DATABASE: app', '            MYSQL_USER: app',
                    '            MYSQL_PASSWORD: local-dev-only', '            MYSQL_RANDOM_ROOT_PASSWORD: "yes"', '        healthcheck:',
                    '            test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-uapp", "-plocal-dev-only"]'],
            '            interval: 2s', '            timeout: 3s', '            retries: 60'],
        has('redis') && ['', '    redis:', '        image: redis:7.4-alpine', '        healthcheck:', '            test: ["CMD", "redis-cli", "ping"]',
            '            interval: 2s', '            timeout: 3s', '            retries: 30'],
        has('kafka') && ['', '    kafka:', '        image: apache/kafka:3.8.0', '        environment:', '            KAFKA_NODE_ID: 1', '            KAFKA_PROCESS_ROLES: broker,controller',
            '            KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093', '            KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092',
            '            KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER', '            KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT',
            '            KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:9093', '            KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1',
            '            KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1', '            KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1',
            health('["CMD", "/opt/kafka/bin/kafka-topics.sh", "--bootstrap-server", "kafka:9092", "--list"]'),
            '', '    kafka-topics:', '        image: apache/kafka:3.8.0',
            '        command: ["/opt/kafka/bin/kafka-topics.sh", "--bootstrap-server", "kafka:9092", "--create", "--if-not-exists", "--topic", "events"]',
            '        depends_on:', '            kafka:', '                condition: service_healthy'],
        has('sqs') && ['', '    # ElasticMQ: a local stand-in for Amazon SQS.', '    sqs:', '        image: softwaremill/elasticmq-native:latest', '        volumes:',
            '            - ./docker/elasticmq.conf:/opt/elasticmq.conf:ro', health('["CMD-SHELL", "wget -q -O /dev/null \'http://127.0.0.1:9324/?Action=ListQueues\'"]')],
        has('s3') && ['', '    # MinIO: a local stand-in for Amazon S3. Every folder in /data is a bucket.', '    s3:', '        image: quay.io/minio/minio:RELEASE.2024-12-18T13-15-44Z',
            '        entrypoint: ["sh", "-c", "mkdir -p /data/files && exec minio server /data"]', '        environment:', '            MINIO_ROOT_USER: app',
            '            MINIO_ROOT_PASSWORD: local-dev-only', health('["CMD", "mc", "ready", "local"]')],
        has('opensearch') && ['', '    opensearch:', '        image: opensearchproject/opensearch:3.8.0', '        environment:', '            discovery.type: single-node',
            '            DISABLE_SECURITY_PLUGIN: "true"', '            DISABLE_INSTALL_DEMO_CONFIG: "true"', '            OPENSEARCH_JAVA_OPTS: -Xms512m -Xmx512m',
            health('["CMD", "curl", "-sf", "http://127.0.0.1:9200/_cluster/health"]')],
        has('eureka') && ['', '    consul:', '        image: hashicorp/consul:1.20', '        command: agent -dev -client 0.0.0.0',
            health('["CMD-SHELL", "wget -q -O - http://127.0.0.1:8500/v1/status/leader | grep -q :"]')]);

    const url = `http://127.0.0.1:${o.port}`;
    files['README.md'] = lines(`# ${o.name}`, '', 'A [Winter Boot](https://suvera.github.io/winter-boot/) service.', '', '## Run it', '',
        'You need Docker.', '', '```bash', 'docker compose up --build', '```', '', 'Then, in another terminal:', '', '```bash',
        `curl "${url}/api/greet?name=Alice"`,
        db && [`curl -X POST ${url}/api/notes -H 'Content-Type: application/json' -d '{"text":"My first note"}'`, `curl ${url}/api/notes`],
        has('caching') && [`curl ${url}/api/report`, `curl ${url}/api/report   # the same createdAt: this one came from the cache`],
        has('async') && `curl -X POST "${url}/api/welcome?name=Alice"   # a second later, look for "Welcome email" in the log`,
        has('redis') && `curl -X POST ${url}/api/visits`,
        has('kafka') && `curl -X POST "${url}/api/events?text=Hello"   # then look for "Kafka event" in the log`,
        has('sqs') && `curl -X POST "${url}/api/messages?text=Hello"   # then look for "SQS message" in the log`,
        has('s3') && [`curl -X POST "${url}/api/files?name=hello.txt&text=Hello"`, `curl ${url}/api/files`],
        has('opensearch') && [`curl -X POST "${url}/api/articles?text=Winter+is+here"`, `curl "${url}/api/articles?q=winter"`],
        has('eureka') && [`curl -X POST ${url}/api/services`, `curl "${url}/api/services?name=${o.name}"`],
        has('scim') && [`curl -X POST ${url}/scim/v2/Users -H 'Authorization: Bearer local-dev-only' -H 'Content-Type: application/scim+json' -d '{"schemas":["urn:ietf:params:scim:schemas:core:2.0:User"],"userName":"alice@example.com","active":true}'`,
            `curl -G ${url}/scim/v2/Users -H 'Authorization: Bearer local-dev-only' --data-urlencode 'filter=userName eq "alice@example.com"'`],
        has('dtce') && `curl -X POST "${url}/api/word-count?text=one+two+three"`, has('openapi') && `curl ${url}/openapi.json`,
        has('actuator') && `curl ${url}/actuator/health`, '```', '',
        'Run `docker compose up --build` again after you change the code.', '',
        has('saml') && ['## Single sign-on', '', 'Connect your identity provider, such as Okta, Entra ID or Keycloak, before the first sign-in:', '',
            `1. Give its administrator ${url}/saml/metadata, or type in the two addresses from it.`,
            '2. Save its signing certificate as `config/idp.pem`.',
            '3. Set `SAML_IDP_ENTITY_ID` and `SAML_IDP_SSO_URL` in `compose.yaml`, then run `docker compose up --build`.',
            `4. Open ${url}/saml/login in your browser. After you sign in, \`/api/me\` shows who you are.`, ''],
        '## Remove it', '', 'This removes the containers, their data and the image built for this project. Your code stays, and so do downloaded images that other projects may use.', '', '```bash',
        'docker compose down -v --rmi local --remove-orphans', '```', '',
        db && ['Everything in the local database is deleted too.', ''],
        '## Before production', '',
        '- Set real passwords through environment variables. The ones in `compose.yaml` are for local use only.',
        '- Commit `composer.lock`, so every build installs the same versions. Create it with:', '', '  ```bash',
        '  docker run --rm -v "$(pwd)":/app -w /app composer:2 composer update --no-install --ignore-platform-reqs', '  ```', '',
        has('saml') && '- Set `APP_URL` to the public https:// address of your app. Identity providers sign their answers for that address.',
        has('scim') && '- Set a long random `SCIM_TOKEN`, for example from `openssl rand -hex 32`, and serve SCIM over HTTPS only.',
        '- The endpoints have no login. Add [Winter Security](https://suvera.github.io/winter-boot/modules/security/) before you expose them.');
    return files;
}

/** A prompt for an AI coding agent; it carries the same tested files as the ZIP. */
export function aiPrompt() {
    const all = { ...DEFAULTS, database: 'pgsql', features: FEATURES.map((f) => f.id).filter((id) => id !== 'doctrine') };
    const files = generate(all);
    const orm = generate({ ...all, features: [...all.features, 'doctrine'] });
    const reference = (list) => list.map(([p, c]) => [`## ${p}`, '', '```', c.trimEnd(), '```', '']);
    return lines('Create a new PHP 8.5 microservice with the Winter Boot framework (https://suvera.github.io/winter-boot/).', '',
        'First ask me these questions in one message, and offer the defaults:', '',
        `1. Project name, in lowercase with dashes (default: ${DEFAULTS.name})`, `2. PHP namespace (default: ${DEFAULTS.namespace})`,
        `3. HTTP port (default: ${DEFAULTS.port})`, '4. Database: PostgreSQL, MySQL or none (default: PostgreSQL)',
        `5. Which features: ${FEATURES.map((f) => f.label).join(', ')} (default: ${FEATURES.filter((f) => DEFAULTS.features.includes(f.id)).map((f) => f.label).join(', ')})`,
        '6. What the service should do, in a sentence or two (optional)', '', 'Then create the project in a new folder named after the project. Rules:', '',
        '- Start from the reference files below. They are a tested project with every feature on except Doctrine ORM. Keep their attributes, `use` lines and config keys exactly.',
        '- Replace the project name, namespace and port everywhere. In composer.json and in PHP strings each backslash is doubled.',
        '- Leave out the files, config blocks, compose services and attributes of features I did not choose.',
        '- MySQL instead of PostgreSQL: use the image suvera/winter-boot-mysql-hookall:latest, a `mysql:host=db;port=3306;dbname=app` URL, `BIGINT AUTO_INCREMENT PRIMARY KEY`, and a mysql:8.4 service.',
        '- No database, Redis, SQS, S3, OpenSearch or service discovery: use the image suvera/winter-boot:latest and remove `hook_flags`.',
        '- Doctrine ORM, only with a database: use the files under "Doctrine ORM variant" in place of the ones with the same path. Add `"suvera/winter-doctrine": "^2.4"` to composer.json, the module `dev\\winterframework\\doctrine\\DoctrineModule` (enabled, no configFile) to application.yml, and under the datasource a `doctrine:` block with `entityPaths: ["/app/src/model"]`.',
        '- Winter Boot looks like Spring Boot but is not the same. Do not invent attributes, classes or config keys. Look them up in https://suvera.github.io/winter-boot/reference/attributes/ and https://suvera.github.io/winter-boot/reference/application-yml/.',
        '- The process stays alive between requests. Never keep data of one request in a static or in a property of a service or controller.',
        '- Use bound parameters in SQL, never string concatenation. Put no real secrets in files.',
        '- If I described what the service should do, add it in the same style after the base project works.', '',
        'Finally run `docker compose up --build -d`, call every endpoint with curl, fix what fails, and show me the results. If you cannot run Docker, say so and give me the commands.',
        '', '# Reference files', '',
        reference(Object.entries(files).filter(([p]) => p !== 'README.md')),
        '# Doctrine ORM variant', '', reference(Object.entries(orm).filter(([p, c]) => p.startsWith('src/') && c !== files[p])));
}
