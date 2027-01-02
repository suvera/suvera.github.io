var e=[{id:`scheduling`,label:`Scheduled job`,hint:`Adds #[EnableScheduling] and a cron job that runs every minute.`},{id:`caching`,label:`Caching`,hint:`Adds #[EnableCaching] and a slow report that is kept for a minute.`},{id:`async`,label:`Async methods`,hint:`Adds #[EnableAsync] and an email that is sent after the response.`},{id:`openapi`,label:`OpenAPI`,hint:`Describes your API at /openapi.json.`},{id:`actuator`,label:`Health and metrics`,hint:`Health check and Prometheus metrics.`},{id:`mcp`,label:`MCP tool for AI agents`,hint:`Lets an AI agent call the greeting as a tool at /mcp.`},{id:`doctrine`,library:!0,needsDatabase:!0,label:`Doctrine ORM`,hint:`Notes become an entity class instead of SQL. Needs a database.`},{id:`redis`,library:!0,label:`Redis`,hint:`A Redis client and a small visit counter endpoint.`},{id:`kafka`,library:!0,label:`Kafka`,hint:`Publishes events and reads them back in a worker.`},{id:`sqs`,library:!0,label:`Amazon SQS`,hint:`Sends messages to a queue and reads them in a worker.`},{id:`s3`,library:!0,label:`Amazon S3 storage`,hint:`Saves and lists files. Uses MinIO on your machine.`},{id:`opensearch`,library:!0,label:`OpenSearch`,hint:`Adds articles and finds them by their text.`},{id:`eureka`,library:!0,label:`Service discovery`,hint:`Registers your service in Consul and finds others by name.`},{id:`scim`,library:!0,needsDatabase:!0,label:`SCIM user sync`,hint:`Lets Okta, Entra ID and others manage your users. Needs a database.`},{id:`saml`,library:!0,label:`SAML single sign-on`,hint:`People sign in with their company account. Adds Redis for the sessions.`},{id:`dtce`,library:!0,label:`Background tasks (DTCE)`,hint:`Hands slow work to separate worker processes.`}],t=new Set(`abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield`.split(` `));function n(e){let n={};(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.name)||e.name.length>60)&&(n.name=`Use lowercase letters, digits and single dashes, like hello-winter.`);let r=e.namespace.split(`\\`);return r.every(e=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(e))?r.some(e=>t.has(e.toLowerCase()))?n.namespace=`"${r.find(e=>t.has(e.toLowerCase()))}" is a reserved PHP word. Choose another name.`:/^dev\\winterframework(\\|$)/i.test(e.namespace)&&(n.namespace=`dev\\winterframework belongs to the framework. Choose your own namespace.`):n.namespace=`Use names separated by single backslashes, like acme\\hello.`,(!Number.isInteger(e.port)||e.port<1024||e.port>65535)&&(n.port=`Use a port from 1024 to 65535.`),n}var r=(...e)=>e.flat(1/0).filter(e=>e!==null&&e!==!1).join(`
`)+`
`,i=String.raw`<?php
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
`,a=String.raw`<?php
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

    #[Value('${`$`}{scim.baseUrl}')]
    private string $baseUrl;

    #[Value('${`$`}{scim.token}')]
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
`,o={SamlController:String.raw`<?php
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

    #[Value('${`$`}{saml.appUrl}')]
    private string $appUrl;

    #[Value('${`$`}{saml.idpEntityId}')]
    private string $idpEntityId;

    #[Value('${`$`}{saml.idpSsoUrl}')]
    private string $idpSsoUrl;

    #[Value('${`$`}{saml.idpCertificateFile}')]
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
`,MeController:String.raw`<?php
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
`,RedisReplayStore:String.raw`<?php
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
`,SessionConfig:String.raw`<?php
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
`};function s(t){let n=n=>(t.features.includes(n)||n===`redis`&&t.features.includes(`saml`))&&(t.database!==`none`||!e.find(e=>e.id===n).needsDatabase),s=t.namespace,c=s.replaceAll(`\\`,`\\\\`),l=t.database===`none`?null:t.database,u=l===`pgsql`,d=e.some(e=>e.library&&e.id!==`doctrine`&&n(e.id)),f=!!(l||n(`redis`)||n(`sqs`)||n(`s3`)||n(`opensearch`)||n(`eureka`)),p=`suvera/winter-boot${l===`mysql`?`-mysql`:``}${f?`-hookall`:``}:latest`,m={},h=(e,t,n=s)=>r(`<?php`,`declare(strict_types=1);`,``,`namespace ${n};`,``,[...e].sort().map(e=>`use ${e};`),e.length?``:null,t);m[`composer.json`]=JSON.stringify({name:`app/${t.name}`,type:`project`,require:{php:`>=8.5`,"suvera/winter-boot":`^2.4.6`,...d?{"suvera/winter-modules":n(`eureka`)?`^2.4.4`:`^2.4`}:{},...n(`doctrine`)?{"suvera/winter-doctrine":`^2.4`}:{}},autoload:{"psr-4":{[`${s}\\`]:`src/`}},config:{"allow-plugins":{"php-http/discovery":!0,"tbachert/spi":!0,...d?{"simplesamlphp/composer-xmlprovider-installer":!1}:{}}},"minimum-stability":`dev`,"prefer-stable":!0},null,4)+`
`,m[`Application.php`]=r(`<?php`,`declare(strict_types=1);`,``,`use dev\\winterframework\\core\\app\\WinterWebSwooleApplication;`,`use dev\\winterframework\\stereotype\\WinterBootApplication;`,n(`caching`)&&`use dev\\winterframework\\stereotype\\cache\\EnableCaching;`,n(`async`)&&`use dev\\winterframework\\stereotype\\task\\EnableAsync;`,n(`scheduling`)&&`use dev\\winterframework\\stereotype\\task\\EnableScheduling;`,l&&`use dev\\winterframework\\stereotype\\txn\\EnableTransactionManagement;`,``,`require_once __DIR__ . '/vendor/autoload.php';`,``,`#[WinterBootApplication(`,`    configDirectory: [__DIR__ . '/config'],`,`    scanNamespaces: [['${c}', __DIR__ . '/src']]`,`)]`,n(`scheduling`)&&`#[EnableScheduling] // without it, #[Scheduled] is ignored`,n(`caching`)&&`#[EnableCaching] // without it, #[Cacheable] is ignored`,n(`async`)&&`#[EnableAsync] // without it, #[Async] methods run at once`,l&&`#[EnableTransactionManagement] // without it, #[Transactional] is ignored`,`class Application {`,`    public static function main(): void {`,`        (new WinterWebSwooleApplication())->run(self::class);`,`    }`,`}`,``,`Application::main();`),m[`config/application.yml`]=r(`server:`,`    port: ${t.port}`,`    address: 0.0.0.0`,f&&[`    swoole:`,`        # Database and network calls let other requests run while they wait.`,`        hook_flags: [SWOOLE_HOOK_ALL, -SWOOLE_HOOK_CURL]`],``,`winter:`,`    application:`,`        name: ${t.name}`,`        id: ${t.name}`,`        version: 1.0.0`,n(`openapi`)&&[`    openapi:`,`        enabled: true`],n(`actuator`)&&[`    prometheus:`,`        # Shares metrics between workers; needs the APCu extension (the Docker image has it).`,`        beanClass: Prometheus\\Storage\\APC`],n(`dtce`)&&[`    queue:`,`        # Internal port of the queue that the background workers share.`,`        port: 7881`],(f||n(`kafka`))&&[``,`propertySources:`,`    -   name: env`,`        provider: dev\\winterframework\\io\\EnvPropertySource`],l&&[``,`datasource:`,`    -   name: defaultdb`,`        isPrimary: true`,`        url: "$env.DB_URL || '${u?`pgsql:host=127.0.0.1;port=5432;dbname=app`:`mysql:host=127.0.0.1;port=3306;dbname=app`}'"`,`        username: "$env.DB_USERNAME || app"`,`        password: "$env.DB_PASSWORD"`,`        driverClass: dev\\winterframework\\pdbc\\pdo\\PdoDataSource`,`        migrations:`,`            enabled: true`,n(`doctrine`)&&[`        doctrine:`,`            entityPaths:`,`                - /app/src/model   # the path inside the Docker image`]],n(`actuator`)&&[``,`management:`,`    endpoints:`,`        enabled: true`,`    endpoint:`,`        health:`,`            enabled: true`,`            path: "actuator/health"`,`        prometheus:`,`            enabled: true`,`            path: "actuator/prometheus"`],n(`scim`)&&[``,`scim:`,`    baseUrl: "$env.SCIM_BASE_URL || 'http://127.0.0.1:${t.port}/scim/v2'"`,`    token: "$env.SCIM_TOKEN"`],n(`saml`)&&[``,`saml:`,`    appUrl: "$env.APP_URL || 'http://127.0.0.1:${t.port}'"`,`    idpEntityId: "$env.SAML_IDP_ENTITY_ID"`,`    idpSsoUrl: "$env.SAML_IDP_SSO_URL"`,`    idpCertificateFile: "$env.SAML_IDP_CERTIFICATE_FILE"`],e.some(e=>e.library&&e.id!==`scim`&&e.id!==`saml`&&n(e.id))&&[``,`modules:`,n(`doctrine`)&&[`    -   module: dev\\winterframework\\doctrine\\DoctrineModule`,`        enabled: true`],[[`redis`,`data\\redis\\RedisModule`],[`kafka`,`kafka\\KafkaModule`],[`sqs`,`sqs\\SqsModule`],[`s3`,`s3\\S3Module`],[`opensearch`,`opensearch\\OpenSearchModule`],[`eureka`,`eureka\\EurekaModule`],[`dtce`,`dtce\\DtceModule`]].filter(([e])=>n(e)).map(([e,t])=>[`    -   module: dev\\winterframework\\${t}`,`        enabled: true`,`        configFile: ${e}-config.yml`])]),m[`src/service/GreetingService.php`]=h([`dev\\winterframework\\stereotype\\Service`],[`#[Service]`,`class GreetingService {`,`    public function greet(string $name): string {`,`        return sprintf('Hello, %s!', $name);`,`    }`,`}`],`${s}\\service`),m[`src/controller/GreetingController.php`]=h([`${s}\\service\\GreetingService`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\RestController`,`dev\\winterframework\\stereotype\\web\\GetMapping`,`dev\\winterframework\\stereotype\\web\\RequestParam`,...n(`mcp`)?[`dev\\winterframework\\stereotype\\mcp\\McpTool`]:[]],[`#[RestController]`,`class GreetingController {`,`    #[Autowired]`,`    private GreetingService $greetings;`,``,`    /**`,`     * Greet somebody by name.`,`     *`,`     * @param string $name who to greet`,`     */`,`    #[GetMapping(path: '/api/greet')]`,n(`mcp`)&&`    #[McpTool]`,`    public function greet(#[RequestParam(required: false)] string $name = 'World'): array {`,`        return ['message' => $this->greetings->greet($name)];`,`    }`,`}`],`${s}\\controller`),l&&(m[`src/model/NewNote.php`]=h([`dev\\winterframework\\validation\\constraints\\Length`,`dev\\winterframework\\validation\\constraints\\NotBlank`],[`/** Request body of POST /api/notes. */`,`class NewNote {`,`    #[NotBlank]`,`    #[Length(max: 200)]`,`    public string $text;`,`}`],`${s}\\model`),n(`doctrine`)&&(m[`src/model/Note.php`]=h([`Doctrine\\ORM\\Mapping\\Column`,`Doctrine\\ORM\\Mapping\\Entity`,`Doctrine\\ORM\\Mapping\\GeneratedValue`,`Doctrine\\ORM\\Mapping\\Id`,`Doctrine\\ORM\\Mapping\\Table`],[`#[Entity]`,`#[Table(name: 'notes')]`,`class Note {`,`    #[Id]`,`    #[GeneratedValue(strategy: 'IDENTITY')]`,`    #[Column(type: 'bigint')]`,`    public private(set) ?int $id = null;`,``,`    public function __construct(`,`        #[Column(length: 200)]`,`        public private(set) string $text,`,`    ) {`,`    }`,`}`],`${s}\\model`)),m[`src/service/NoteService.php`]=n(`doctrine`)?h([`${s}\\model\\Note`,`Doctrine\\ORM\\EntityManager`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\Service`,`dev\\winterframework\\txn\\stereotype\\Transactional`],[`#[Service]`,`class NoteService {`,`    // Every request gets its own EntityManager behind this one.`,`    #[Autowired]`,`    private EntityManager $em;`,``,`    public function latest(): array {`,`        $notes = $this->em->getRepository(Note::class)->findBy([], ['id' => 'DESC'], 50);`,``,`        return array_map(static fn(Note $note): array => ['id' => $note->id, 'text' => $note->text], $notes);`,`    }`,``,`    #[Transactional(transactionManager: 'defaultdb-doctrine-emtxn')]`,`    public function add(string $text): void {`,`        $this->em->persist(new Note($text));`,`    }`,`}`],`${s}\\service`):h([`dev\\winterframework\\pdbc\\PdbcTemplate`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\Service`,`dev\\winterframework\\txn\\stereotype\\Transactional`],[`#[Service]`,`class NoteService {`,`    #[Autowired]`,`    private PdbcTemplate $pdbc;`,``,`    public function latest(): array {`,`        $rows = $this->pdbc->queryForList('SELECT id, text FROM notes ORDER BY id DESC LIMIT 50');`,``,`        return array_map(static fn(array $row): array => ['id' => $row['id'], 'text' => $row['text']], $rows);`,`    }`,``,`    #[Transactional]`,`    public function add(string $text): void {`,`        $this->pdbc->update('INSERT INTO notes (text) VALUES (:text)', ['text' => $text]);`,`    }`,`}`],`${s}\\service`),m[`src/controller/NoteController.php`]=h([`${s}\\model\\NewNote`,`${s}\\service\\NoteService`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\RestController`,`dev\\winterframework\\stereotype\\web\\GetMapping`,`dev\\winterframework\\stereotype\\web\\PostMapping`,`dev\\winterframework\\stereotype\\web\\RequestBody`],[`#[RestController]`,`class NoteController {`,`    #[Autowired]`,`    private NoteService $notes;`,``,`    #[GetMapping(path: '/api/notes')]`,`    public function list(): array {`,`        return $this->notes->latest();`,`    }`,``,`    #[PostMapping(path: '/api/notes')]`,`    public function add(#[RequestBody] NewNote $note): array {`,`        $this->notes->add($note->text);`,``,`        return ['saved' => true];`,`    }`,`}`],`${s}\\controller`),m[`migrations/defaultdb/001-create-notes.sql`]=r(`CREATE TABLE notes (`,u?`    id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,`:`    id   BIGINT AUTO_INCREMENT PRIMARY KEY,`,`    text VARCHAR(200) NOT NULL`,`);`),m[`bin/migrate.php`]=r(`<?php`,`declare(strict_types=1);`,``,`use dev\\winterframework\\core\\app\\WinterMigrationApplication;`,`use dev\\winterframework\\stereotype\\WinterBootApplication;`,``,`require_once dirname(__DIR__) . '/vendor/autoload.php';`,``,`#[WinterBootApplication(`,`    configDirectory: [__DIR__ . '/../config'],`,`    scanNamespaces: [['${c}', __DIR__ . '/../src']]`,`)]`,`class MigrationApplication {`,`    public static function main(): void {`,`        (new WinterMigrationApplication())->run(self::class);`,`    }`,`}`,``,`MigrationApplication::main();`)),n(`redis`)&&(m[`config/redis-config.yml`]=r(`phpredis:`,`    singles:`,`        -   name: mainRedis`,`            host: "$env.REDIS_HOST || 127.0.0.1"`,`            port: 6379`),m[`src/controller/VisitController.php`]=h([`dev\\winterframework\\data\\redis\\phpredis\\PhpRedisTemplate`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\RestController`,`dev\\winterframework\\stereotype\\web\\PostMapping`],[`#[RestController]`,`class VisitController {`,`    #[Autowired]`,`    private PhpRedisTemplate $redis;`,``,`    #[PostMapping(path: '/api/visits')]`,`    public function visit(): array {`,`        return ['visits' => $this->redis->incr('visits')];`,`    }`,`}`],`${s}\\controller`));let g=[`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\RestController`,`dev\\winterframework\\stereotype\\web\\PostMapping`,`dev\\winterframework\\stereotype\\web\\RequestParam`],_=`dev\\winterframework\\stereotype\\web\\GetMapping`;if(n(`kafka`)&&(m[`config/kafka-config.yml`]=r(`bootstrap.servers: "$env.KAFKA_SERVERS || 127.0.0.1:9092"`,``,`producers:`,`    -   name: events`,`        topic: events`,``,`consumers:`,`    -   name: ${t.name}`,`        topics: [events]`,`        workerNum: 1`,`        workerClass: ${s}\\consumer\\EventConsumer`,`        auto.offset.reset: earliest`),m[`src/controller/EventController.php`]=h([...g,`dev\\winterframework\\kafka\\KafkaService`],[`#[RestController]`,`class EventController {`,`    #[Autowired]`,`    private KafkaService $kafka;`,``,`    #[PostMapping(path: '/api/events')]`,`    public function publish(#[RequestParam] string $text): array {`,`        $this->kafka->produce('events', $text, null); // the last value is the key`,``,`        return ['published' => true];`,`    }`,`}`],`${s}\\controller`),m[`src/consumer/EventConsumer.php`]=h([`dev\\winterframework\\kafka\\consumer\\AbstractConsumer`,`dev\\winterframework\\kafka\\consumer\\ConsumerRecords`],[`/** Runs in its own process. Kafka marks an event as read after consume() returns. */`,`class EventConsumer extends AbstractConsumer {`,`    public function consume(ConsumerRecords $records): void {`,`        foreach ($records as $record) {`,`            self::logInfo('Kafka event: ' . $record->getValue());`,`        }`,`    }`,`}`],`${s}\\consumer`)),n(`sqs`)&&(m[`config/sqs-config.yml`]=r(`# Local development talks to ElasticMQ. On AWS, set your region and remove`,`# endpoint and credentials to use the IAM role of the machine.`,`sqs:`,`    connections:`,`        -   name: mainSqs`,`            version: latest`,`            region: us-east-1`,`            endpoint: "$env.SQS_ENDPOINT || 'http://127.0.0.1:9324'"`,`            credentials:`,`                key: local`,`                secret: local`,``,`    consumers:`,`        -   name: messages-consumer`,`            connection: mainSqs`,`            queueName: messages`,`            waitTimeSeconds: 5`,`            workerNum: 1`,`            workerClass: ${s}\\consumer\\MessageConsumer`),m[`docker/elasticmq.conf`]=r(`include classpath("application.conf")`,``,`# Queues created when the local SQS server starts.`,`queues {`,`    messages {}`,`}`),m[`src/controller/MessageController.php`]=h([...g,`dev\\winterframework\\sqs\\SqsService`],[`#[RestController]`,`class MessageController {`,`    #[Autowired]`,`    private SqsService $sqs;`,``,`    #[PostMapping(path: '/api/messages')]`,`    public function send(#[RequestParam] string $text): array {`,`        return ['sent' => $this->sqs->send('mainSqs', 'messages', $text)];`,`    }`,`}`],`${s}\\controller`),m[`src/consumer/MessageConsumer.php`]=h([`dev\\winterframework\\sqs\\consumer\\AbstractConsumer`,`dev\\winterframework\\sqs\\consumer\\ConsumerRecords`],[`/** Runs in its own process. A message is deleted from the queue after consume() returns. */`,`class MessageConsumer extends AbstractConsumer {`,`    public function consume(ConsumerRecords $records): void {`,`        foreach ($records as $record) {`,`            self::logInfo('SQS message: ' . $record->getBody());`,`        }`,`    }`,`}`],`${s}\\consumer`)),n(`s3`)&&(m[`config/s3-config.yml`]=r(`# Local development talks to MinIO. On AWS, set your region and remove endpoint,`,`# use_path_style_endpoint and credentials to use the IAM role of the machine.`,`s3:`,`    -   name: mainS3`,`        version: latest`,`        region: us-east-1`,`        endpoint: "$env.S3_ENDPOINT || 'http://127.0.0.1:9000'"`,`        use_path_style_endpoint: true`,`        credentials:`,`            key: "$env.S3_KEY || app"`,`            secret: "$env.S3_SECRET"`),m[`src/controller/FileController.php`]=h([...g,_,`dev\\winterframework\\s3\\S3Template`],[`#[RestController]`,`class FileController {`,`    private const string BUCKET = 'files';`,``,`    #[Autowired]`,`    private S3Template $s3;`,``,`    #[PostMapping(path: '/api/files')]`,`    public function save(#[RequestParam] string $name, #[RequestParam] string $text): array {`,`        $this->s3->putObject(['Bucket' => self::BUCKET, 'Key' => $name, 'Body' => $text, 'ContentType' => 'text/plain']);`,``,`        return ['saved' => $name];`,`    }`,``,`    #[GetMapping(path: '/api/files')]`,`    public function list(): array {`,`        $result = $this->s3->listObjectsV2(['Bucket' => self::BUCKET, 'MaxKeys' => 50]);`,``,`        return array_column($result['Contents'] ?? [], 'Key');`,`    }`,`}`],`${s}\\controller`)),n(`opensearch`)&&(m[`config/opensearch-config.yml`]=r(`# The local server has no login. For a real one, use https and add username and password.`,`opensearch:`,`    -   name: mainSearch`,`        hosts:`,`            - "$env.OPENSEARCH_URL || 'http://127.0.0.1:9200'"`,`        retries: 3`),m[`src/controller/ArticleController.php`]=h([...g,_,`dev\\winterframework\\opensearch\\OpenSearchTemplate`],[`#[RestController]`,`class ArticleController {`,`    private const string INDEX = 'articles';`,``,`    #[Autowired]`,`    private OpenSearchTemplate $search;`,``,`    #[PostMapping(path: '/api/articles')]`,`    public function add(#[RequestParam] string $text): array {`,`        // refresh makes the article searchable at once; leave it out when you add many.`,`        $result = $this->search->index(['index' => self::INDEX, 'body' => ['text' => $text], 'refresh' => true]);`,``,`        return ['id' => $result['_id']];`,`    }`,``,`    #[GetMapping(path: '/api/articles')]`,`    public function find(#[RequestParam] string $q): array {`,`        $result = $this->search->search([`,`            'index' => self::INDEX,`,`            'ignore_unavailable' => true, // no articles yet`,`            'body' => ['query' => ['match' => ['text' => $q]]],`,`        ]);`,``,`        return array_map(static fn(array $hit): string => $hit['_source']['text'], $result['hits']['hits']);`,`    }`,`}`],`${s}\\controller`)),n(`eureka`)&&(m[`config/eureka-config.yml`]=r(`consul:`,`    -   name: mainConsul`,`        serviceUrl: "$env.CONSUL_URL || 'http://127.0.0.1:8500'"`),m[`src/controller/ServiceController.php`]=h([...g,_,`dev\\winterframework\\eureka\\consul\\CatalogRegistration`,`dev\\winterframework\\eureka\\consul\\DiscoveryClient`],[`#[RestController]`,`class ServiceController {`,`    #[Autowired]`,`    private DiscoveryClient $consul;`,``,`    #[PostMapping(path: '/api/services')]`,`    public function register(): array {`,`        // In a real service, do this when the app starts.`,`        $this->consul->register(new CatalogRegistration(`,`            node: gethostname(),`,`            address: gethostbyname(gethostname()),`,`            serviceName: '${t.name}',`,`            servicePort: ${t.port},`,`        ));`,``,`        return ['registered' => '${t.name}'];`,`    }`,``,`    #[GetMapping(path: '/api/services')]`,`    public function find(#[RequestParam] string $name): array {`,`        $found = $this->consul->getNodesForService($name);`,``,`        return array_map(static fn(array $row): string => $row['Address'] . ':' . $row['ServicePort'], $found->data);`,`    }`,`}`],`${s}\\controller`)),n(`scim`)&&(m[`migrations/defaultdb/002-create-scim-users.sql`]=r(`CREATE TABLE scim_users (`,`    id        VARCHAR(32)  NOT NULL PRIMARY KEY,`,`    user_name VARCHAR(255) NOT NULL UNIQUE,`,`    data      TEXT         NOT NULL`,`);`),m[`src/scim/ScimUserService.php`]=i.replaceAll(`NAMESPACE`,()=>s),m[`src/scim/ScimController.php`]=a.replaceAll(`NAMESPACE`,()=>s)),n(`saml`))for(let[e,t]of Object.entries(o))m[`src/saml/${e}.php`]=t.replaceAll(`NAMESPACE`,()=>s);n(`dtce`)&&(m[`config/dtce-config.yml`]=r(`# Disk storage and the shared queue work on one machine. For several machines use`,`# the Redis, Kafka or database handlers.`,`tasks:`,`    -   name: wordCount`,`        storage:`,`            handler: dev\\winterframework\\dtce\\task\\storage\\TaskIOStorageDisk`,`            path: /tmp`,`        worker:`,`            total: 2`,`            class: ${s}\\task\\WordCountWorker`,`        queue:`,`            handler: dev\\winterframework\\dtce\\task\\storage\\TaskQueueShared`),m[`src/task/WordCountWorker.php`]=h([`dev\\winterframework\\dtce\\task\\worker\\AbstractTaskWorker`,`dev\\winterframework\\dtce\\task\\worker\\TaskOutput`,`dev\\winterframework\\dtce\\task\\worker\\output\\ArrayOutput`],[`/** Runs in a worker process, not in the web process. Put your slow work here. */`,`class WordCountWorker extends AbstractTaskWorker {`,`    public function work(mixed $input): TaskOutput {`,`        $output = new ArrayOutput();`,`        $output->set(['words' => str_word_count($input['text']), 'workerPid' => getmypid()]);`,``,`        return $output;`,`    }`,`}`],`${s}\\task`),m[`src/controller/WordCountController.php`]=h([...g,`dev\\winterframework\\dtce\\task\\service\\TaskExecutionServiceFactory`,`RuntimeException`],[`#[RestController]`,`class WordCountController {`,`    #[Autowired]`,`    private TaskExecutionServiceFactory $tasks;`,``,`    #[PostMapping(path: '/api/word-count')]`,`    public function count(#[RequestParam] string $text): array {`,`        // executeTask() waits for the answer. addTask() returns a task id at once.`,`        $result = $this->tasks->executionService('wordCount')->executeTask(['text' => $text]);`,`        if (!$result->isSuccess()) {`,`            throw new RuntimeException('The wordCount task failed');`,`        }`,``,`        return $result->getResult()->get();`,`    }`,`}`],`${s}\\controller`)),n(`scheduling`)&&(m[`src/job/HeartbeatJob.php`]=h([`dev\\winterframework\\stereotype\\Component`,`dev\\winterframework\\task\\scheduling\\stereotype\\Scheduled`,`dev\\winterframework\\util\\log\\Wlf4p`],[`#[Component]`,`class HeartbeatJob {`,`    use Wlf4p;`,``,`    // Every minute. Cron fields: minute hour day month weekday.`,`    #[Scheduled(cron: '* * * * *')]`,`    public function beat(): void {`,`        self::logInfo('Heartbeat job ran');`,`    }`,`}`],`${s}\\job`)),n(`caching`)&&(m[`src/service/CacheConfig.php`]=h([`dev\\winterframework\\cache\\CacheConfiguration`,`dev\\winterframework\\cache\\CacheManager`,`dev\\winterframework\\cache\\impl\\InMemoryCache`,`dev\\winterframework\\cache\\impl\\SimpleCacheManager`,`dev\\winterframework\\stereotype\\Bean`,`dev\\winterframework\\stereotype\\Configuration`],[`#[Configuration]`,`class CacheConfig {`,`    // Each worker process keeps its own copy of this cache.`,`    #[Bean]`,`    public function cacheManager(): CacheManager {`,`        $manager = new SimpleCacheManager();`,`        $manager->addCache(new InMemoryCache(`,`            'reports',`,`            CacheConfiguration::get(maximumSize: 1000, expireAfterWriteMs: 60_000)`,`        ));`,``,`        return $manager;`,`    }`,`}`],`${s}\\service`),m[`src/service/ReportService.php`]=h([`dev\\winterframework\\cache\\stereotype\\Cacheable`,`dev\\winterframework\\stereotype\\Service`],[`#[Service]`,`class ReportService {`,`    #[Cacheable('reports')]`,`    public function build(): array {`,`        usleep(500_000); // stands for slow work`,``,`        return ['createdAt' => gmdate('H:i:s')];`,`    }`,`}`],`${s}\\service`),m[`src/controller/ReportController.php`]=h([`${s}\\service\\ReportService`,`dev\\winterframework\\stereotype\\Autowired`,`dev\\winterframework\\stereotype\\RestController`,_],[`#[RestController]`,`class ReportController {`,`    #[Autowired]`,`    private ReportService $reports;`,``,`    #[GetMapping(path: '/api/report')]`,`    public function report(): array {`,`        return $this->reports->build();`,`    }`,`}`],`${s}\\controller`)),n(`async`)&&(m[`src/service/WelcomeMailer.php`]=h([`dev\\winterframework\\stereotype\\Service`,`dev\\winterframework\\task\\async\\stereotype\\Async`,`dev\\winterframework\\util\\log\\Wlf4p`],[`#[Service]`,`class WelcomeMailer {`,`    use Wlf4p;`,``,`    // Runs in a background process. Pass only simple values, such as an id or a text.`,`    #[Async]`,`    public function send(string $name): void {`,`        sleep(1); // stands for slow work`,`        self::logInfo('Welcome email sent to ' . $name);`,`    }`,`}`],`${s}\\service`),m[`src/controller/WelcomeController.php`]=h([...g,`${s}\\service\\WelcomeMailer`],[`#[RestController]`,`class WelcomeController {`,`    #[Autowired]`,`    private WelcomeMailer $mailer;`,``,`    #[PostMapping(path: '/api/welcome')]`,`    public function welcome(#[RequestParam] string $name): array {`,`        $this->mailer->send($name); // returns at once`,``,`        return ['queued' => true];`,`    }`,`}`],`${s}\\controller`)),m.Dockerfile=r(`FROM composer:2 AS vendor`,`WORKDIR /app`,`COPY composer.json composer.lock* ./`,`RUN composer install --no-dev --no-interaction --ignore-platform-reqs`,`COPY src/ src/`,`RUN composer dump-autoload --no-dev --optimize --ignore-platform-reqs`,``,`FROM ${p}`,`WORKDIR /app`,`COPY --from=vendor /app/vendor/ vendor/`,`COPY Application.php ./`,`COPY src/ src/`,`COPY config/ config/`,l&&[`COPY bin/ bin/`,`COPY migrations/ migrations/`],``,`EXPOSE ${t.port}`,`CMD ["php", "Application.php"]`),m[`.dockerignore`]=r(`vendor/`,`.git/`,`.env`),m[`.gitignore`]=r(`/vendor/`,`.env`);let v=e=>l&&[`${e}DB_URL: "${u?`pgsql:host=db;port=5432;dbname=app`:`mysql:host=db;port=3306;dbname=app`}"`,`${e}DB_USERNAME: app`,`${e}DB_PASSWORD: local-dev-only`,...n(`scim`)?[`${e}SCIM_TOKEN: local-dev-only`]:[]],y=n(`saml`)?[`            # Ask the administrator of your identity provider for these three.`,`            SAML_IDP_ENTITY_ID: https://idp.example.com/metadata`,`            SAML_IDP_SSO_URL: https://idp.example.com/sso`,`            SAML_IDP_CERTIFICATE_FILE: /app/config/idp.pem`]:[],b=[v(`            `)||[],y,n(`redis`)?`            REDIS_HOST: redis`:[],n(`kafka`)?`            KAFKA_SERVERS: kafka:9092`:[],n(`sqs`)?`            SQS_ENDPOINT: http://sqs:9324`:[],n(`s3`)?[`            S3_ENDPOINT: http://s3:9000`,`            S3_KEY: app`,`            S3_SECRET: local-dev-only`]:[],n(`opensearch`)?`            OPENSEARCH_URL: http://opensearch:9200`:[],n(`eureka`)?`            CONSUL_URL: http://consul:8500`:[]].flat(),x=[l&&[`migrate`,`completed_successfully`],n(`redis`)&&[`redis`,`healthy`],n(`kafka`)&&[`kafka-topics`,`completed_successfully`],n(`sqs`)&&[`sqs`,`healthy`],n(`s3`)&&[`s3`,`healthy`],n(`opensearch`)&&[`opensearch`,`healthy`],n(`eureka`)&&[`consul`,`healthy`]].filter(Boolean),S=e=>[`        healthcheck:`,`            test: ${e}`,`            interval: 2s`,`            timeout: 10s`,`            retries: 60`];m[`compose.yaml`]=r(`# For local development. Use real secrets in production.`,`services:`,`    app:`,`        build: .`,`        ports:`,`            - "127.0.0.1:${t.port}:${t.port}"`,b.length>0&&[`        environment:`,b],x.length>0&&[`        depends_on:`,x.map(([e,t])=>[`            ${e}:`,`                condition: service_${t}`])],l&&[``,`    migrate:`,`        build: .`,`        command: ["php", "bin/migrate.php", "--configDir", "/app/config", "--sqlPath", "/app/migrations"]`,`        environment:`,v(`            `),y,`        depends_on:`,`            db:`,`                condition: service_healthy`,``,`    db:`,u?[`        image: postgres:17-alpine`,`        environment:`,`            POSTGRES_DB: app`,`            POSTGRES_USER: app`,`            POSTGRES_PASSWORD: local-dev-only`,`        healthcheck:`,`            test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "app"]`]:[`        image: mysql:8.4`,`        environment:`,`            MYSQL_DATABASE: app`,`            MYSQL_USER: app`,`            MYSQL_PASSWORD: local-dev-only`,`            MYSQL_RANDOM_ROOT_PASSWORD: "yes"`,`        healthcheck:`,`            test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-uapp", "-plocal-dev-only"]`],`            interval: 2s`,`            timeout: 3s`,`            retries: 60`],n(`redis`)&&[``,`    redis:`,`        image: redis:7.4-alpine`,`        healthcheck:`,`            test: ["CMD", "redis-cli", "ping"]`,`            interval: 2s`,`            timeout: 3s`,`            retries: 30`],n(`kafka`)&&[``,`    kafka:`,`        image: apache/kafka:3.8.0`,`        environment:`,`            KAFKA_NODE_ID: 1`,`            KAFKA_PROCESS_ROLES: broker,controller`,`            KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093`,`            KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092`,`            KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER`,`            KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT`,`            KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:9093`,`            KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1`,`            KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1`,`            KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1`,S(`["CMD", "/opt/kafka/bin/kafka-topics.sh", "--bootstrap-server", "kafka:9092", "--list"]`),``,`    kafka-topics:`,`        image: apache/kafka:3.8.0`,`        command: ["/opt/kafka/bin/kafka-topics.sh", "--bootstrap-server", "kafka:9092", "--create", "--if-not-exists", "--topic", "events"]`,`        depends_on:`,`            kafka:`,`                condition: service_healthy`],n(`sqs`)&&[``,`    # ElasticMQ: a local stand-in for Amazon SQS.`,`    sqs:`,`        image: softwaremill/elasticmq-native:latest`,`        volumes:`,`            - ./docker/elasticmq.conf:/opt/elasticmq.conf:ro`,S(`["CMD-SHELL", "wget -q -O /dev/null 'http://127.0.0.1:9324/?Action=ListQueues'"]`)],n(`s3`)&&[``,`    # MinIO: a local stand-in for Amazon S3. Every folder in /data is a bucket.`,`    s3:`,`        image: quay.io/minio/minio:RELEASE.2024-12-18T13-15-44Z`,`        entrypoint: ["sh", "-c", "mkdir -p /data/files && exec minio server /data"]`,`        environment:`,`            MINIO_ROOT_USER: app`,`            MINIO_ROOT_PASSWORD: local-dev-only`,S(`["CMD", "mc", "ready", "local"]`)],n(`opensearch`)&&[``,`    opensearch:`,`        image: opensearchproject/opensearch:3.8.0`,`        environment:`,`            discovery.type: single-node`,`            DISABLE_SECURITY_PLUGIN: "true"`,`            DISABLE_INSTALL_DEMO_CONFIG: "true"`,`            OPENSEARCH_JAVA_OPTS: -Xms512m -Xmx512m`,S(`["CMD", "curl", "-sf", "http://127.0.0.1:9200/_cluster/health"]`)],n(`eureka`)&&[``,`    consul:`,`        image: hashicorp/consul:1.20`,`        command: agent -dev -client 0.0.0.0`,S(`["CMD-SHELL", "wget -q -O - http://127.0.0.1:8500/v1/status/leader | grep -q :"]`)]);let C=`http://127.0.0.1:${t.port}`;return m[`README.md`]=r(`# ${t.name}`,``,`A [Winter Boot](https://suvera.github.io/winter-boot/) service.`,``,`## Run it`,``,`You need Docker.`,``,"```bash",`docker compose up --build`,"```",``,`Then, in another terminal:`,``,"```bash",`curl "${C}/api/greet?name=Alice"`,l&&[`curl -X POST ${C}/api/notes -H 'Content-Type: application/json' -d '{"text":"My first note"}'`,`curl ${C}/api/notes`],n(`caching`)&&[`curl ${C}/api/report`,`curl ${C}/api/report   # the same createdAt: this one came from the cache`],n(`async`)&&`curl -X POST "${C}/api/welcome?name=Alice"   # a second later, look for "Welcome email" in the log`,n(`redis`)&&`curl -X POST ${C}/api/visits`,n(`kafka`)&&`curl -X POST "${C}/api/events?text=Hello"   # then look for "Kafka event" in the log`,n(`sqs`)&&`curl -X POST "${C}/api/messages?text=Hello"   # then look for "SQS message" in the log`,n(`s3`)&&[`curl -X POST "${C}/api/files?name=hello.txt&text=Hello"`,`curl ${C}/api/files`],n(`opensearch`)&&[`curl -X POST "${C}/api/articles?text=Winter+is+here"`,`curl "${C}/api/articles?q=winter"`],n(`eureka`)&&[`curl -X POST ${C}/api/services`,`curl "${C}/api/services?name=${t.name}"`],n(`scim`)&&[`curl -X POST ${C}/scim/v2/Users -H 'Authorization: Bearer local-dev-only' -H 'Content-Type: application/scim+json' -d '{"schemas":["urn:ietf:params:scim:schemas:core:2.0:User"],"userName":"alice@example.com","active":true}'`,`curl -G ${C}/scim/v2/Users -H 'Authorization: Bearer local-dev-only' --data-urlencode 'filter=userName eq "alice@example.com"'`],n(`dtce`)&&`curl -X POST "${C}/api/word-count?text=one+two+three"`,n(`openapi`)&&`curl ${C}/openapi.json`,n(`actuator`)&&`curl ${C}/actuator/health`,"```",``,"Run `docker compose up --build` again after you change the code.",``,n(`saml`)&&[`## Single sign-on`,``,`Connect your identity provider, such as Okta, Entra ID or Keycloak, before the first sign-in:`,``,`1. Give its administrator ${C}/saml/metadata, or type in the two addresses from it.`,"2. Save its signing certificate as `config/idp.pem`.","3. Set `SAML_IDP_ENTITY_ID` and `SAML_IDP_SSO_URL` in `compose.yaml`, then run `docker compose up --build`.",`4. Open ${C}/saml/login in your browser. After you sign in, \`/api/me\` shows who you are.`,``],`## Remove it`,``,`This removes the containers, their data and the image built for this project. Your code stays, and so do downloaded images that other projects may use.`,``,"```bash",`docker compose down -v --rmi local --remove-orphans`,"```",``,l&&[`Everything in the local database is deleted too.`,``],`## Before production`,``,"- Set real passwords through environment variables. The ones in `compose.yaml` are for local use only.","- Commit `composer.lock`, so every build installs the same versions. Create it with:",``,"  ```bash",`  docker run --rm -v "$(pwd)":/app -w /app composer:2 composer update --no-install --ignore-platform-reqs`,"  ```",``,n(`saml`)&&"- Set `APP_URL` to the public https:// address of your app. Identity providers sign their answers for that address.",n(`scim`)&&"- Set a long random `SCIM_TOKEN`, for example from `openssl rand -hex 32`, and serve SCIM over HTTPS only.",`- The endpoints have no login. Add [Winter Security](https://suvera.github.io/winter-boot/modules/security/) before you expose them.`),m}var c=Uint32Array.from({length:256},(e,t)=>{for(let e=0;e<8;e++)t=t&1?0xedb88320^t>>>1:t>>>1;return t>>>0});function l(e){let t=0xffffffff;for(let n of e)t=c[(t^n)&255]^t>>>8;return(t^0xffffffff)>>>0}function u(e,t,n=new Date){let r=new TextEncoder,i=n.getHours()<<11|n.getMinutes()<<5|n.getSeconds()>>1,a=n.getFullYear()-1980<<9|n.getMonth()+1<<5|n.getDate(),o=[],s=[],c=0;for(let[n,u]of Object.entries(e)){let e=r.encode(`${t}/${n}`),f=r.encode(u),p=[[20,2],[2048,2],[0,2],[i,2],[a,2],[l(f),4],[f.length,4],[f.length,4],[e.length,2],[0,2]],m=d(67324752,p);o.push(m,e,f),s.push(d(33639248,[[788,2],...p,[0,2],[0,2],[0,2],[33188<<16>>>0,4],[c,4]]),e),c+=m.length+e.length+f.length}let u=s.reduce((e,t)=>e+t.length,0),f=Object.keys(e).length,p=d(0x6054b50,[[0,2],[0,2],[f,2],[f,2],[u,4],[c,4],[0,2]]),m=new Uint8Array(c+u+p.length),h=0;for(let e of[...o,...s,p])m.set(e,h),h+=e.length;return m}function d(e,t){let n=[[e,4],...t],r=new DataView(new ArrayBuffer(n.reduce((e,[,t])=>e+t,0))),i=0;for(let[e,t]of n)t===2?r.setUint16(i,e,!0):r.setUint32(i,e,!0),i+=t;return new Uint8Array(r.buffer)}for(let e of document.querySelectorAll(`form.starter`)){let t=e.querySelector(`.status`),r=()=>{let t=new FormData(e);return{name:String(t.get(`name`)).trim(),namespace:String(t.get(`namespace`)).trim().replace(/^\\+|\\+$/g,``),port:Number(t.get(`port`)),database:String(t.get(`database`)),features:t.getAll(`features`).map(String)}},i=()=>{let t=new FormData(e).get(`database`)===`none`;for(let n of e.querySelectorAll(`[data-needs-database]`))n.disabled=t;let i=r(),a=n(i);for(let t of e.querySelectorAll(`[data-error]`)){let n=t.dataset.error;t.textContent=a[n]??``,e.querySelector(`[name="${n}"]`).setAttribute(`aria-invalid`,String(n in a))}if(Object.keys(a).length===0){let t=Object.keys(s(i)).sort();e.querySelector(`[data-count]`).textContent=String(t.length),e.querySelector(`[data-files]`).replaceChildren(...t.map(e=>{let t=document.createElement(`li`);return t.textContent=e,t}))}return a};e.addEventListener(`input`,()=>{t.textContent=``,i()}),e.addEventListener(`submit`,n=>{n.preventDefault();let a=Object.keys(i())[0];if(a){e.querySelector(`[name="${a}"]`).focus();return}let o=r(),c=document.createElement(`a`);c.href=URL.createObjectURL(new Blob([u(s(o),o.name)],{type:`application/zip`})),c.download=`${o.name}.zip`,c.click(),setTimeout(()=>URL.revokeObjectURL(c.href),1e4),t.textContent=`${o.name}.zip was created. Unzip it, open the folder and run: docker compose up --build`}),i()}