import hudson.model.*
import hudson.security.FullControlOnceLoggedInAuthorizationStrategy
import hudson.security.HudsonPrivateSecurityRealm
import hudson.slaves.DumbSlave
import hudson.slaves.JNLPLauncher
import hudson.slaves.RetentionStrategy
import hudson.tasks.BatchFile
import jenkins.model.Jenkins
import jenkins.model.JenkinsLocationConfiguration

def j = Jenkins.get()
def base = new File(System.getenv('JB_JENKINS_ROOT'))
if (!(j.securityRealm instanceof HudsonPrivateSecurityRealm)) {
    def realm = new HudsonPrivateSecurityRealm(false)
    realm.createAccount('jb-admin', new File(base, 'admin-password.txt').text.trim())
    j.securityRealm = realm
}
def access = new FullControlOnceLoggedInAuthorizationStrategy()
access.allowAnonymousRead = false
j.authorizationStrategy = access
j.numExecutors = 0
j.slaveAgentPort = -1
JenkinsLocationConfiguration.get().setUrl('http://127.0.0.1:8181/')
def nodeName = 'jb-orquestador'
if (j.getNode(nodeName) == null) {
    def worker = new DumbSlave(nodeName, new File(base, 'agent').absolutePath, new JNLPLauncher())
    worker.numExecutors = 1
    worker.mode = Node.Mode.EXCLUSIVE
    worker.retentionStrategy = RetentionStrategy.Always.INSTANCE
    j.addNode(worker)
}
new File(base, 'agent-secret.txt').text = j.getComputer(nodeName).jnlpMac
['JB-Verificar': 'check', 'JB-Desplegar': 'deploy'].each { jobName, mode ->
    def job = j.getItem(jobName) ?: j.createProject(FreeStyleProject, jobName)
    job.setAssignedNode(j.getNode(nodeName))
    job.setConcurrentBuild(false)
    job.setDescription(mode == 'check' ? 'Comprueba el recorrido Jenkins → GitHub Actions.' : 'Promueve un SHA de main y sigue el resultado de GitHub Actions.')
    job.setBuildDiscarder(new hudson.tasks.LogRotator(-1, 40, -1, -1))
    if (mode == 'deploy') {
        job.removeProperty(ParametersDefinitionProperty)
        job.addProperty(new ParametersDefinitionProperty(
            new ChoiceParameterDefinition('DESTINO', ['seleccionar', 'dev', 'prod'] as String[], 'Selecciona el entorno de destino.'),
            new StringParameterDefinition('SHA', '', 'SHA completo de un commit de main.')))
    }
    job.buildersList.replaceBy([new BatchFile('@echo off\r\npowershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%JB_JENKINS_ROOT%\\dispatch.ps1" -Mode ' + mode)])
    job.save()
}
j.save()
