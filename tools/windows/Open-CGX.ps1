[CmdletBinding()]
param([string]$CarrierPath, [switch]$Probe, [switch]$NoBrowser, [ValidateSet('Open','BrowseFileSpace','StageFileSpace','StageDataSpace')][string]$Action='Open')
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root='C:\Cognigrex'
$selection='NO_CARRIER_SELECTED'
$uri=$null
$selectedGrex=$null
$stateId=$null
$carrierHash=$null
$carrierBytes=$null
# Select by actual bytes and embedded identity, never by receipt modification time.
function Resolve-LocalCarrierReceipt([string]$Path,[string]$NamePattern){
    $digest=(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
    $receiptRoot='C:\CGX\Cognigrex\Receipts'
    $matches=@(Get-ChildItem -LiteralPath $receiptRoot -File | Where-Object {$_.Name -match $NamePattern} | ForEach-Object {
        try {
            $item=Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json
            if($item.PSObject.Properties['sha256'] -and [string]$item.sha256 -ieq $digest -and
               $item.PSObject.Properties['object_id'] -and [string]$item.object_id -match '^cgx:[A-Za-z0-9:._-]+$' -and
               $item.PSObject.Properties['state_id'] -and [string]$item.state_id -match '^S[0-9]{1,8}$' -and
               $item.PSObject.Properties['dbr_root'] -and [string]$item.dbr_root -match '^[0-9a-fA-F]{64}$'){
                $item
            }
        }catch{ # Unreadable or malformed receipts cannot supply a pin.
        }
    })
    if($matches.Count -eq 0){throw 'No local custody receipt matches the selected carrier bytes.'}
    $identities=@($matches | ForEach-Object { ([string]$_.object_id)+'|'+([string]$_.state_id)+'|'+([string]$_.dbr_root).ToLowerInvariant() } | Select-Object -Unique)
    if($identities.Count -ne 1){throw 'Conflicting custody receipts for identical bytes.'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive=[IO.Compression.ZipFile]::OpenRead($Path)
    try {
        $entries=@($archive.Entries | Where-Object {$_.FullName -ceq 'cgx/bootstrap.json'})
        if($entries.Count -ne 1 -or $entries[0].Length -gt 65536){throw 'Invalid carrier bootstrap.'}
        $reader=[IO.StreamReader]::new($entries[0].Open())
        try{$boot=$reader.ReadToEnd() | ConvertFrom-Json}finally{$reader.Dispose()}
        $pin=$matches[0]
        if($boot.object_id -cne $pin.object_id -or $boot.state_id -cne $pin.state_id -or $boot.dbr_root -ine $pin.dbr_root){throw 'Custody receipt bootstrap identity mismatch.'}
    }finally{$archive.Dispose()}
    if($Path -ieq 'C:\CGX\LOAD.Lite.cgx' -and (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ine $digest){throw 'LOAD Lite changed during receipt verification.'}
    return $pin
}
# Explicit local selection; preserve source data without executing it.
function Stage-UniSpaceSource([string]$Path,[string]$Facet){
    $full=[IO.Path]::GetFullPath($Path)
    if($full -notmatch '^[A-Za-z]:\\' -or $full.Substring(2).Contains(':')){throw 'Ordinary local file required.'}
    $item=Get-Item -LiteralPath $full
    if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Redirected or directory source held.'}
    if($item.Length -gt 67108864){throw 'Use the existing large-carrier intake lane.'}
    $digest=(Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLowerInvariant()
    $root='C:\CGX\CGX_Manual_Intake'
    $drop=Join-Path $root 'UniSpaceDrop'
    $dest=Join-Path $drop $digest
    $ext=$item.Extension.ToLowerInvariant()
    if($ext -notmatch '^\.[a-z0-9]{1,12}$'){$ext='.bin'}
    $record=[ordered]@{schema='CGX-WINDOWS-SOURCE-INTAKE/1';requested_facet=$Facet;source_name=$item.Name;source_path=$full;sha256=$digest;bytes=$item.Length;state='QUEUED_FOR_OWNER_PRIVATE_INTAKE';source_modified=$false;canonical_mutation=$false;native_admitted=$false;execution_authorized=$false}
    if($Probe -or $NoBrowser){$record.state='PROBE_ONLY';$record | ConvertTo-Json;return}
    foreach($d in @($root,'C:\CGX\Cognigrex\State')){
        $ri=Get-Item -LiteralPath $d
        if(-not $ri.PSIsContainer -or ($ri.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Approved local intake and state directories required.'}
    }
    if(-not(Test-Path -LiteralPath $drop)){New-Item -ItemType Directory -Path $drop | Out-Null}
    if((Get-Item -LiteralPath $drop).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Redirected intake refused.'}
    if(-not(Test-Path -LiteralPath $dest)){
        $tmp=Join-Path 'C:\CGX\Cognigrex\State' ('unispace-drop-'+[Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $tmp | Out-Null
        $target=Join-Path $tmp ('source'+$ext)
        Copy-Item -LiteralPath $full -Destination $target
        if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ine $digest -or (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ine $digest){throw 'Source changed; candidate retained outside intake.'}
        [IO.Directory]::Move($tmp,$dest)
    }
    if((Get-Item -LiteralPath $dest).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Redirected intake object refused.'}
    $payloads=@(Get-ChildItem -LiteralPath $dest -File | Where-Object {$_.Name -like 'source.*'})
    if($payloads.Count -ne 1 -or ($payloads[0].Attributes -band [IO.FileAttributes]::ReparsePoint) -or (Get-FileHash -LiteralPath $payloads[0].FullName -Algorithm SHA256).Hash -ine $digest){throw 'Existing payload mismatch.'}
    $record.payload=$payloads[0].Name
    $raw=[Text.Encoding]::UTF8.GetBytes(($record | ConvertTo-Json -Depth 5))
    $hasher=[Security.Cryptography.SHA256]::Create()
    try{$key=[BitConverter]::ToString($hasher.ComputeHash($raw)).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose()}
    $receipt=Join-Path $dest ('request-'+$key+'.json')
    if(-not(Test-Path -LiteralPath $receipt)){
        $f=[IO.File]::Open($receipt,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try{$f.Write($raw,0,$raw.Length);$f.Flush($true)}finally{$f.Dispose()}
    }
    $record | ConvertTo-Json -Depth 5
}
if($Action -in @('StageFileSpace','StageDataSpace')){
    if(-not $CarrierPath){throw 'Explicit source selection required.'}
    $facet=if($Action -eq 'StageFileSpace'){'filespace'}else{'dataspace'}
    Stage-UniSpaceSource $CarrierPath $facet
    return
}

if($CarrierPath){
    $full=[IO.Path]::GetFullPath($CarrierPath)
    if([IO.Path]::GetExtension($full) -ine '.cgx'){throw 'Only .cgx carrier selections accepted.'}
    if(-not(Test-Path -LiteralPath $full -PathType Leaf)){throw 'CGX carrier file not found.'}
    $entryBootstrap=$null
    if($full -ieq 'C:\CGX\LOAD.Lite.cgx'){
        $lite=Resolve-LocalCarrierReceipt $full '^CGX_LOAD(?:_LITE|\.LITE)_(HYDRATION[1-3]_MINT|OBJECT_MINT_BATCH)_\d{8}(?:_\d{4})?\.json$'
        $entryBootstrap=[pscustomobject]@{object_id=$lite.object_id;state_id=$lite.state_id;dbr_root=$lite.dbr_root;sha256=$lite.sha256;role='bootstrap_projection'}
        $full='C:\CGX\LOAD.cgx'
    }
    if($full -ieq 'C:\CGX\LOAD.cgx'){
        $pin=Resolve-LocalCarrierReceipt $full '^CGX_LOAD_(INTERNAL_PAYLOAD_CUSTODY|DIGITAL_OBJECTS|DRIVE_SOURCE_OBJECT_BINDING|DRIVE_CELL_SNAPSHOT_BINDING|COMPONENT_ATLAS_BINDING|CAD_SOURCE_BINDING|OBJECT_MINT_BATCH)_\d{8}(?:_\d{4})?\.json$'
        $python='D:\LightSpeed\Environment\Scripts\python.exe'
        $resolver='D:\LightSpeed\App\lightspeed_runtime\cgx_object_context.py'
        $out=Join-Path ([IO.Path]::GetTempPath()) ('UniSpace-LOAD-'+[guid]::NewGuid().ToString()+'.html')
        try{
            $result=& $python $resolver --render-local-load $full --expected-sha256 $pin.sha256 --output $out
            if($LASTEXITCODE -ne 0){throw 'LOAD object view rejected the carrier.'}
            $view=$result | ConvertFrom-Json
            if(-not $view.ok -or $view.state_id -ne $pin.state_id -or $view.object_id -ne $pin.object_id){throw 'LOAD receipt identity mismatch.'}
            if($Probe -or $NoBrowser){Remove-Item -LiteralPath $out; $view | Add-Member -NotePropertyName browser_opened -NotePropertyValue $false -Force}
            else{Start-Process -FilePath $out | Out-Null; $view | Add-Member -NotePropertyName browser_open_requested -NotePropertyValue $true -Force}
            if($entryBootstrap){$view | Add-Member -NotePropertyName entry_bootstrap -NotePropertyValue $entryBootstrap -Force}
            $view | ConvertTo-Json -Depth 5
            return
        }catch{if(Test-Path -LiteralPath $out){Remove-Item -LiteralPath $out};throw}
    }
    $reviewRoot='C:\CGX\Cognigrex\State\Review'
    $head=Get-Content -LiteralPath (Join-Path $reviewRoot 'CGX_CURRENT_HANDOFF_LATEST.json') -Raw | ConvertFrom-Json
    $index=[IO.Path]::GetFullPath([string]$head.versioned_current)
    if((Split-Path -Parent $index) -ine $reviewRoot -or (Get-FileHash -LiteralPath $index -Algorithm SHA256).Hash -ine $head.current_sha256){throw 'Review pointer integrity failure'}
    $review=Get-Content -LiteralPath $index -Raw | ConvertFrom-Json
    $entry=@($review.family_resolution_review.carriers.PSObject.Properties | Where-Object {[string]$_.Value.path -ieq $full})
    if($entry.Count -gt 1){throw 'Ambiguous carrier reference'}
    if($entry.Count -eq 1){
        $record=$entry[0].Value
        if((Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ine $record.sha256){throw 'Selected carrier digest mismatch'}
        $mapping=@{
            'cgx:root:cognigrex'=@('cognigrex','cgx://cognigrex/')
            'cgx:domain:romer'=@('romer-grex','cgx://cognigrex/romer')
            'cgx:domain:eco'=@('eco-grex','cgx://cognigrex/eco')
            'cgx:domain:emassc'=@('emassc','cgx://cognigrex/emassc')
            'cgx:domain:lightspeed'=@('lightspeed','cgx://cognigrex/emassc/lightspeed')
        }
        $binding=$mapping[[string]$record.semantic_object_id]
        if(-not $binding -or [string]$record.state_id -notmatch '^S[0-9]{1,8}$'){throw 'Unrecognised carrier identity or revision'}
        $selectedGrex=$binding[0]; $uri=$binding[1]; $stateId=[string]$record.state_id
        $carrierHash=[string]$record.sha256
        $carrierBytes=(Get-Item -LiteralPath $full).Length
        if($carrierBytes -ne [long]$record.bytes){throw 'Selected carrier size mismatch'}
        $selection='VERIFIED_LOCAL_REVIEW_REFERENCE'
    }else{
    $known=@{
      'C:\Cognigrex\Cognigrex.cgx'='cgx://cognigrex/'
      'C:\Cognigrex\Domains\Romer.cgx'='cgx://cognigrex/romer'
      'C:\Cognigrex\Domains\Eco.cgx'='cgx://cognigrex/eco'
      'C:\Cognigrex\Domains\EMASSC.cgx'='cgx://cognigrex/emassc'
      'C:\Cognigrex\Domains\LS.cgx'='cgx://cognigrex/emassc/lightspeed'
    }
    $rootItem=Get-Item -LiteralPath $root
    $physicalRoot=if($rootItem.LinkType -eq 'Junction'){[string]$rootItem.Target}else{$root}
    foreach($item in $known.GetEnumerator()){
        $physicalCarrier=Join-Path $physicalRoot $item.Key.Substring($root.Length+1)
        $entryAlias=Join-Path (Split-Path -Parent $physicalRoot) 'Cognigrex.cgx'
        if(($item.Value -eq 'cgx://cognigrex/' -and [string]::Equals($full,$entryAlias,[StringComparison]::OrdinalIgnoreCase)) -or
           [string]::Equals($full,$item.Key,[StringComparison]::OrdinalIgnoreCase) -or
           [string]::Equals($full,$physicalCarrier,[StringComparison]::OrdinalIgnoreCase)){
            $uri=$item.Value
            break
        }
    }
    if($uri){
        $resolved= & (Join-Path $root 'Tools\resolve-cgx.ps1') $uri | ConvertFrom-Json
        if(-not $resolved.carrier_exists){throw 'CGX domain carrier missing.'}
        $register=Get-Content -LiteralPath (Join-Path $root 'cognigrex.root.json') -Raw | ConvertFrom-Json
        $expected=if($uri -eq 'cgx://cognigrex/'){$register.root_carrier.sha256}else{
            $domain=($uri.TrimEnd('/') -split '/')[-1]
            $register.domains.$domain.sha256
        }
        if(-not $expected -or (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ine $expected){
            throw 'Selected CGX carrier does not match the root register; review required.'
        }
        $carrierHash=[string]$expected
        $carrierBytes=(Get-Item -LiteralPath $full).Length
        $selection='KNOWN_CGX_LOCAL_REFERENCE'
    }else{
        # Do not open, read, import or forward the bytes of unknown carriers.
        $selection='EXTERNAL_CGX_REVIEW_REQUIRED_NO_IMPORT'
    }
    }
}
$url=$null
foreach($candidate in @('http://127.0.0.1:4173/','http://127.0.0.1:8080/')){
    try{
        $response=Invoke-WebRequest -Uri $candidate -UseBasicParsing -TimeoutSec 2
        if($response.StatusCode -eq 200){$url=$candidate;break}
    }catch{}
}
if($uri -and -not $selectedGrex){
    $selectedGrex=switch($uri){
        'cgx://cognigrex/' {'cognigrex'}
        'cgx://cognigrex/romer' {'romer-grex'}
        'cgx://cognigrex/eco' {'eco-grex'}
        'cgx://cognigrex/emassc' {'emassc'}
        'cgx://cognigrex/emassc/lightspeed' {'lightspeed'}
    }
}
if($url -and $selectedGrex){
    $view=if($Action -eq 'BrowseFileSpace'){'filespace'}else{'command'}
    $url=$url+'?view='+$view+'&grex='+[Uri]::EscapeDataString($selectedGrex)
    if($stateId){$url=$url+'&cgx_state='+[Uri]::EscapeDataString($stateId)}
    if($carrierHash -and $carrierBytes -gt 0 -and $carrierBytes -le 16777216){
        $url=$url+'&cgx_sha256='+[Uri]::EscapeDataString($carrierHash.ToLowerInvariant())+'&cgx_bytes='+$carrierBytes
    }
}
if(-not $Probe -and -not $NoBrowser -and $url){
    $chrome=Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
    if(Test-Path -LiteralPath $chrome){
        Start-Process -FilePath $chrome -ArgumentList @('--new-window',('--app='+$url)) | Out-Null
    }else{Start-Process -FilePath $url | Out-Null}
}
[pscustomobject]@{
    schema='CGX-WINDOWS-LIGHT-SHELL-OPEN/0.1'
    state=$(if($url){'LOCAL_OPERATOR_AVAILABLE'}else{'LOCAL_OPERATOR_OFFLINE'})
    selection=$selection
    requested_action=$Action
    cgx_uri=$uri
    requested_grex=$selectedGrex
    requested_state=$stateId
    native_admitted=$false
    operator_url=$url
    root_path=$root
    provider_mode='existing_lightspeed_only'
    file_import=$false
    canonical_mutation=$false
    windows_default_changed=$false
} | ConvertTo-Json -Depth 3
