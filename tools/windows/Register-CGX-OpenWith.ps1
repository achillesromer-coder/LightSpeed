[CmdletBinding()]
param([switch]$Install, [switch]$Remove, [switch]$Probe)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if($Install -and $Remove){throw 'Install and Remove are mutually exclusive.'}
$script='C:\Cognigrex\Interfaces\Open-CGX.ps1'
$hostExe=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$prog='Cognigrex.LightSpeedOpen'
$base='HKCU:\Software\Classes'
$menu=Join-Path $base 'SystemFileAssociations\.cgx\shell\CGXOpenLightSpeed'
$progKey=Join-Path $base $prog
$with=Join-Path $base '.cgx\OpenWithProgids'
$legacyCommand=('"'+$hostExe+'" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+$script+'" -CarrierPath "%1"')
$command=('"'+$hostExe+'" -NoProfile -NonInteractive -File "'+$script+'" -CarrierPath "%1"')
$verbs=@(
    @{key=(Join-Path $base 'SystemFileAssociations\.cgx\shell\CGXBrowseFileSpace');label='Browse CGX FileSpace';action='BrowseFileSpace'},
    @{key=(Join-Path $base 'SystemFileAssociations\.cgx\shell\CGXStageFileSpace');label='Add to UniSpace FileSpace (review)';action='StageFileSpace'},
    @{key=(Join-Path $base 'SystemFileAssociations\.cgx\shell\CGXStageDataSpace');label='Add to UniSpace DataSpace (review)';action='StageDataSpace'}
)
foreach($verb in $verbs){$verb.command=('"'+$hostExe+'" -NoProfile -NonInteractive -File "'+$script+'" -Action '+$verb.action+' -CarrierPath "%1"')}
$defaultKey=Join-Path $base '.cgx'
$originalDefault=if(Test-Path $defaultKey){(Get-Item $defaultKey).GetValue('')}else{$null}
$appName='UniSpace (Cognigrex)'
$appPath='Software\Cognigrex\Capabilities'
$appKey='HKCU:\'+$appPath
$appsKey='HKCU:\Software\RegisteredApplications'
$assocKey=Join-Path $appKey 'FileAssociations'
$userChoice='HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.cgx\UserChoice'
$beforeChoice=if(Test-Path $userChoice){(Get-Item $userChoice).GetValue('ProgId')}else{$null}
$description='Open CGX carriers in the existing contextual UniSpace interface.'
function Assert-RegistryValue([string]$key,[string]$name,[string]$expected){
    if(Test-Path -LiteralPath $key){
        $old=(Get-Item -LiteralPath $key).GetValue($name,$null)
        if($null -ne $old -and $old -cne $expected){throw ('Registry collision: '+$key+' / '+$name)}
    }
}
if($Install -or $Remove){
    Assert-RegistryValue $appsKey $appName $appPath
    Assert-RegistryValue $appKey 'ApplicationName' $appName
    Assert-RegistryValue $appKey 'ApplicationDescription' $description
    Assert-RegistryValue $assocKey '.cgx' $prog
}
if($Remove -and $beforeChoice -eq $prog){throw 'Select another default in Windows Settings before unregistering UniSpace.'}

if($Install){
    if(-not (Test-Path -LiteralPath $script -PathType Leaf)){throw 'Missing reviewed CGX operator launcher.'}
    if((Get-ExecutionPolicy) -eq 'AllSigned' -and (Get-AuthenticodeSignature -LiteralPath $script).Status -ne 'Valid'){throw 'Windows requires a signed launcher. Signing policy unchanged.'}
    foreach($verb in $verbs){
        $key=$verb.key
        if(Test-Path -LiteralPath $key){
            $child=Join-Path $key 'command'
            if(-not(Test-Path -LiteralPath $child) -or (Get-Item -LiteralPath $child).GetValue('') -cne $verb.command){throw ('Existing association collision at '+$key)}
        }
    }
    foreach($key in @($menu,$progKey)){
        if(Test-Path -LiteralPath $key){
            $child=Join-Path $key 'shell\open\command'
            if($key -eq $menu){$child=Join-Path $key 'command'}
            if(-not (Test-Path $child) -or (Get-Item $child).GetValue('') -cnotin @($command,$legacyCommand)){
                throw ('Existing association collision at '+$key)
            }
        }
    }
    New-Item -Path $menu -Force | Out-Null
    Set-Item -Path $menu -Value 'Open in Cognigrex (LightSpeed)'
    New-Item -Path (Join-Path $menu 'command') -Force | Out-Null
    Set-Item -Path (Join-Path $menu 'command') -Value $command
    New-Item -Path $progKey -Force | Out-Null
    Set-Item -Path $progKey -Value 'Cognigrex user-level LS GO viewer (no import)'
    New-Item -Path (Join-Path $progKey 'shell\open\command') -Force | Out-Null
    Set-Item -Path (Join-Path $progKey 'shell\open\command') -Value $command
    New-Item -Path $with -Force | Out-Null
    New-ItemProperty -Path $with -Name $prog -Value '' -PropertyType String -Force | Out-Null
    foreach($verb in $verbs){
        New-Item -Path $verb.key -Force | Out-Null
        Set-Item -LiteralPath $verb.key -Value $verb.label
        $child=Join-Path $verb.key 'command'
        New-Item -Path $child -Force | Out-Null
        Set-Item -LiteralPath $child -Value $verb.command
    }
}
if($Install){
    New-Item -Path $appKey -Force | Out-Null
    New-ItemProperty -Path $appKey -Name ApplicationName -Value $appName -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $appKey -Name ApplicationDescription -Value $description -PropertyType String -Force | Out-Null
    New-Item -Path $assocKey -Force | Out-Null
    New-ItemProperty -Path $assocKey -Name '.cgx' -Value $prog -PropertyType String -Force | Out-Null
    New-Item -Path $appsKey -Force | Out-Null
    New-ItemProperty -Path $appsKey -Name $appName -Value $appPath -PropertyType String -Force | Out-Null
}

if($Remove){
    foreach($verb in $verbs){
        if(Test-Path -LiteralPath $verb.key){
            $child=Join-Path $verb.key 'command'
            if(-not(Test-Path -LiteralPath $child) -or (Get-Item -LiteralPath $child).GetValue('') -cne $verb.command){throw ('Refusing to remove modified key: '+$verb.key)}
        }
    }
    foreach($key in @($menu,$progKey)){
        $child=if($key -eq $menu){Join-Path $key 'command'}else{Join-Path $key 'shell\open\command'}
        if(Test-Path $key){
            if(-not(Test-Path $child) -or (Get-Item $child).GetValue('') -cnotin @($command,$legacyCommand)){throw ('Refusing to remove modified key: '+$key)}
            Remove-Item -LiteralPath $key -Recurse -Force
        }
    }
    if(Test-Path $with){Remove-ItemProperty -Path $with -Name $prog -ErrorAction SilentlyContinue}
    foreach($verb in $verbs){if(Test-Path -LiteralPath $verb.key){Remove-Item -LiteralPath $verb.key -Recurse -Force}}
}
if($Remove){
    if(Test-Path $appsKey){Remove-ItemProperty -Path $appsKey -Name $appName -ErrorAction SilentlyContinue}
    if(Test-Path $assocKey){Remove-ItemProperty -Path $assocKey -Name '.cgx' -ErrorAction SilentlyContinue}
    if(Test-Path $appKey){
        Remove-ItemProperty -Path $appKey -Name ApplicationName -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path $appKey -Name ApplicationDescription -ErrorAction SilentlyContinue
    }
}
$afterChoice=if(Test-Path $userChoice){(Get-Item $userChoice).GetValue('ProgId')}else{$null}
if($afterChoice -cne $beforeChoice){throw 'Unexpected Windows UserChoice change'}
$registered=$false
if((Test-Path $appsKey) -and (Test-Path $assocKey)){
    $registered=((Get-Item $appsKey).GetValue($appName) -ceq $appPath -and (Get-Item $assocKey).GetValue('.cgx') -ceq $prog)
}

$now=if(Test-Path $defaultKey){(Get-Item $defaultKey).GetValue('')}else{$null}
if($now -cne $originalDefault){throw 'Unexpected Windows .cgx default association mutation!'}
$menuCmd=Join-Path $menu 'command'
[pscustomobject]@{
    schema='CGX-WINDOWS-OPENWITH-REG/0.1'
    installed=$(if(Test-Path $menuCmd){(Get-Item $menuCmd).GetValue('') -ceq $command}else{$false})
    operation=$(if($Install){'install'}elseif($Remove){'remove'}else{'probe'})
    default_class=$now
    registered_default_apps_candidate=$registered
    user_choice=$afterChoice
    user_choice_matches=($afterChoice -eq $prog)
    changed_default=$false
    user_scope='HKCU_ONLY'
    reversible=$true
    new_file_parser=$false
    source_script=$script
    signing_policy=(Get-ExecutionPolicy)
    context_actions=@($verbs | ForEach-Object { @{action=$_.action;installed=(Test-Path -LiteralPath (Join-Path $_.key 'command'))} })
} | ConvertTo-Json -Depth 4
