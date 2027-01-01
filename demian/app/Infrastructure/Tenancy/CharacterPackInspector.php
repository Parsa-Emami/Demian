<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use DomainException;

/** Bounded inspection of installed, immutable showcase assets; not full DCS certification. */
final class CharacterPackInspector
{
    private function file(string $relative,int $limit): string
    {
        $root=realpath(public_path('assets/characters'));
        $path=realpath(public_path('assets/characters/'.$relative));
        if (!$root || !$path || !str_starts_with($path,$root.DIRECTORY_SEPARATOR) || !is_file($path) || filesize($path)>$limit) throw new DomainException('Character asset unavailable.');
        $bytes=file_get_contents($path);
        if (!is_string($bytes) || strlen($bytes)>$limit) throw new DomainException('Character asset unavailable.');
        return $bytes;
    }
    private function json(string $bytes): array
    {
        $v=json_decode($bytes,true,64,JSON_THROW_ON_ERROR);
        if (!is_array($v)) throw new DomainException('Invalid character asset.');
        return $v;
    }
    public function installed(): array
    {
        $manifest=$this->json($this->file('character-manifest-v4.json',262144));$result=[];
        foreach ($manifest['characters']??[] as $entry) {
            $slug=$entry['slug']??null;$pack=$entry['pack_version']??null;
            if (!in_array($slug, config('demian-arcade.characters'), true) || !is_string($slug) || !preg_match('/\A[a-z][a-z0-9-]{0,31}\z/D',$slug) || !is_int($pack) || $pack<1 || $pack>999 ||
                ($entry['has_shipped_assets']??null)!==true || ($entry['production_status']??null)!=='gold_standard_production' ||
                !in_array($entry['manifest']??null,[$slug.'/manifests/character_manifest_v4.json',$slug.'/manifests/character_manifest_v4-v'.$pack.'.json'],true)) continue;
            if (isset($result[$slug])) throw new DomainException('Duplicate canonical character.');
            $result[$slug]=$entry;
        }
        return $result;
    }
    public function inspect(string $slug): array
    {
        $entry=$this->installed()[$slug]??null;
        if (!$entry) throw new DomainException('Character not installed.');
        $pack=$entry['pack_version'];$manifestBytes=$this->file($entry['manifest'],262144);$manifest=$this->json($manifestBytes);
        $identity=$manifest['identity_contract']??null;
        if (($manifest['character_key']??null)!==$slug || ($manifest['pack_version']??null)!==$pack ||
            !is_string($identity) || !preg_match('/\A[a-zA-Z0-9_-]+\.json\z/D',$identity)) throw new DomainException('Identity mismatch.');
        $identityBytes=$this->file($slug.'/manifests/'.$identity,524288);$identityDoc=$this->json($identityBytes);
        if (($identityDoc['character_key']??null)!==$slug) throw new DomainException('Identity contract mismatch.');
        $prefix=$slug.'/'.$slug;
        $atlasBytes=$this->file($prefix.'-atlas-v'.$pack.'-lite.json',4194304);$atlas=$this->json($atlasBytes);
        $format = ($entry['sprite_format'] ?? null) === 'webp' ? 'webp' : 'png';
        $imageName = $slug.'-spritesheet-v'.$pack.'-lite.'.$format;
        $image=$this->file($slug.'/'.$imageName,4194304);
        $preview=$this->file($prefix.'-preview-v'.$pack.'.png',2097152);
        $size=@getimagesizefromstring($image);$portrait=@getimagesizefromstring($preview);
        $meta=$atlas['meta']??[];$w=$meta['size']['w']??null;$h=$meta['size']['h']??null;
        $sha=hash('sha256',$image);
        if (($meta['slug']??null)!==$slug || ($meta['version']??null)!==$pack || ($meta['variant']??null)!=='lite' ||
            ($meta['image']??null)!==$imageName ||
            ($meta['imageRevision']??null)!==$sha || ($meta['artIntegrity']??null)!=='valid' ||
            !$size || $size['mime']!=='image/'.$format || $size[0]!==$w || $size[1]!==$h || $w<1 || $h<1 || $w>4096 || $h>4096 || $w*$h*4>8388608 ||
            !$portrait || $portrait['mime']!=='image/png' || $portrait[0]>1024 || $portrait[1]>1024 ||
            ($atlas['pivot']['x']??null)!==0.5 || ($atlas['pivot']['y']??null)!==0.94 ||
            ($atlas['display']['worldWidth']??null)!==3.75 || ($atlas['display']['worldHeight']??null)!==3.75 ||
            ($atlas['render']['lockBodyScale']??null)!==true || ($atlas['render']['preserveAspectRatio']??null)!==true ||
            ($atlas['render']['frameBlend']??null)!==false || ($atlas['render']['singleSilhouette']??null)!==true ||
            ($atlas['render']['physicsOwnsJumpHeight']??null)!==true) throw new DomainException('Character geometry or asset mismatch.');
        $frames=$atlas['frames']??null;
        if (!is_array($frames) || !$frames || count($frames)>10000) throw new DomainException('Invalid frames.');
        foreach ($frames as $f) {
            foreach (['x','y','w','h'] as $k) if (!is_int($f[$k]??null)) throw new DomainException('Invalid frame.');
            if ($f['x']<0 || $f['y']<0 || $f['w']<1 || $f['h']<1 || $f['x']>$w-$f['w'] || $f['y']>$h-$f['h']) throw new DomainException('Frame outside atlas.');
        }
        foreach (['idle','walk','run','sprint','jump','fall','land'] as $name) {
            $animation=$atlas['animations'][$name]??null;
            foreach (['s','sw','w','nw','n','ne','e','se'] as $dir) {
                $refs=$animation['framesByDirection'][$dir]??null;
                if (!is_array($refs) || !$refs || count($refs)>1024) throw new DomainException('Missing animation direction.');
                foreach ($refs as $ref) if (!is_string($ref) || !isset($frames[$ref])) throw new DomainException('Invalid animation frame.');
            }
        }
        $receipt=['slug'=>$slug,'pack_version'=>$pack,'manifest_sha'=>hash('sha256',$manifestBytes),'identity_sha'=>hash('sha256',$identityBytes),'atlas_sha'=>hash('sha256',$atlasBytes),'sprite_sha'=>$sha,'preview_sha'=>hash('sha256',$preview),'decoded_bytes'=>$w*$h*4,'scope'=>'lite-showcase-only'];
        return $receipt+['digest'=>hash('sha256',json_encode($receipt,JSON_THROW_ON_ERROR))];
    }
}
