require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try {
    $input = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
    $env = App\Models\Environment::where('uuid', $input['uuid'])->sole();
    $project = $env->project;
    if ($project->uuid !== $input['project'] || $env->name !== $input['stage']) {
        throw new RuntimeException();
    }
    Illuminate\Support\Facades\DB::transaction(function () use ($env, $project, $input) {
        foreach ($input['defaults'] as $name => $value) {
            $env->environment_variables()->firstOrCreate(['key'=>$name], [
                'type'=>'environment', 'team_id'=>$project->team_id,
                'value'=>$value, 'is_literal'=>true,
            ]);
        }
        foreach ($input['seed'] as $name => $value) {
            $var = $env->environment_variables()->where('key', $name)->first();
            if (!$var) {
                $env->environment_variables()->create([
                    'type'=>'environment', 'team_id'=>$project->team_id,
                    'key'=>$name, 'value'=>$value,
                    'is_literal'=>true, 'is_shown_once'=>true,
                    'comment'=>'Managed by HotCollect. Do not edit without a coordinated rotation.',
                ]);
            } elseif (!hash_equals($value, (string)$var->value)) {
                throw new RuntimeException();
            } elseif ($var->project_id === $project->id) {
                $var->project_id = null;
                $var->saveQuietly();
            }
        }
    });
    $result = [];
    foreach ($env->environment_variables()->whereIn('key', $input['keys'])->get() as $v) {
        if (isset($result[$v->key])) throw new RuntimeException();
        $result[$v->key] = (string)$v->value;
    }
    echo json_encode($result, JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    fwrite(STDERR, get_class($e)." while loading HotCollect variables\n");
    exit(1);
}
